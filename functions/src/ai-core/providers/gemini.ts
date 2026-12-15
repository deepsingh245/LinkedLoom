import { AIProvider, AIRequest, AIResult, AIToolsRequest, AIToolsResult, AIToolTurn, CallOptions, GroundedResult, ProviderError, StructuredAIResult, StructuredSpec } from "../types";
import { GROUNDING_COST_MICRO_USD_PER_QUERY } from "../pricing";
import { parseStructured, toProviderJsonSchema } from "./structured";

// Lazy: the SDK is only needed when a Gemini call is actually made (keeps cold starts and deploy discovery fast).
const sdk = () => require("@google/genai") as typeof import("@google/genai");

function toProviderError(error: unknown): ProviderError {
    if (error instanceof ProviderError) return error;
    if (error instanceof sdk().ApiError) {
        const status = error.status;
        if (status === 401 || status === 403) return new ProviderError("auth", "Gemini rejected the API key.", status);
        if (status === 400 && /api key/i.test(error.message)) return new ProviderError("auth", "Gemini rejected the API key.", status);
        if (status === 429) return new ProviderError("rate_limit", "Gemini rate limit reached.", status);
        if (status >= 400 && status < 500) return new ProviderError("bad_request", `Gemini rejected the request (${status}).`, status, error.message);
        return new ProviderError("unavailable", `Gemini is unavailable (${status}).`, status);
    }
    // Timeouts / network errors after the request was sent: outcome unknown.
    return new ProviderError("ambiguous", "Gemini request did not complete.");
}

const client = (apiKey: string, timeoutMs: number) => new (sdk().GoogleGenAI)({ apiKey, httpOptions: { timeout: timeoutMs } });

async function generate(request: AIRequest, options: CallOptions, json?: Record<string, unknown>): Promise<AIResult> {
    try {
        const response = await client(options.apiKey, options.timeoutMs).models.generateContent({
            model: request.model,
            contents: request.prompt,
            config: {
                ...(request.system ? { systemInstruction: request.system } : {}),
                maxOutputTokens: request.maxOutputTokens,
                ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
                ...(json ? { responseMimeType: "application/json", responseJsonSchema: json } : {}),
            },
        });
        const usage = response.usageMetadata;
        return {
            text: response.text ?? "",
            usage: {
                inputTokens: usage?.promptTokenCount ?? 0,
                // Thinking tokens are billed as output.
                outputTokens: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
            },
            model: request.model,
            provider: "gemini",
        };
    } catch (error) {
        throw toProviderError(error);
    }
}

/**
 * Google Search grounded call. Gemini can't combine the search tool with a JSON schema, so this
 * is a plain-text call; we use its `sources` (the pages the answer was grounded on) and read the
 * pages ourselves. Search queries are billed on top of tokens.
 */
async function search(request: AIRequest, options: CallOptions): Promise<GroundedResult> {
    try {
        const response = await client(options.apiKey, options.timeoutMs).models.generateContent({
            model: request.model,
            contents: request.prompt,
            config: {
                ...(request.system ? { systemInstruction: request.system } : {}),
                maxOutputTokens: request.maxOutputTokens,
                tools: [{ googleSearch: {} }],
            },
        });
        const grounding = response.candidates?.[0]?.groundingMetadata;
        const sources = (grounding?.groundingChunks ?? [])
            .map((chunk) => ({ url: chunk.web?.uri ?? "", title: chunk.web?.title ?? chunk.web?.domain ?? "" }))
            .filter((s) => s.url);
        const queries = grounding?.webSearchQueries ?? [];
        const usage = response.usageMetadata;
        return {
            text: response.text ?? "",
            usage: {
                inputTokens: usage?.promptTokenCount ?? 0,
                outputTokens: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
            },
            model: request.model,
            provider: "gemini",
            sources,
            queries,
            extraCostMicroUsd: queries.length * GROUNDING_COST_MICRO_USD_PER_QUERY,
        };
    } catch (error) {
        throw toProviderError(error);
    }
}

type GeminiContent = import("@google/genai").Content;

/** Provider-neutral turns → Gemini `contents`. A model turn with `raw` is echoed back untouched. */
export function toGeminiContents(turns: AIToolTurn[]): GeminiContent[] {
    return turns.map((turn): GeminiContent => {
        if (turn.role === "user") return { role: "user", parts: [{ text: turn.text }] };
        if (turn.role === "model") {
            if (turn.raw) return turn.raw as GeminiContent;
            return {
                role: "model",
                parts: [
                    ...(turn.text ? [{ text: turn.text }] : []),
                    ...(turn.toolCalls ?? []).map((c) => ({ functionCall: { ...(c.id ? { id: c.id } : {}), name: c.name, args: c.args } })),
                ],
            };
        }
        return {
            role: "user",
            parts: turn.results.map((r) => ({
                functionResponse: { ...(r.id ? { id: r.id } : {}), name: r.name, response: { output: r.result } },
            })),
        };
    });
}

async function generateWithTools(request: AIToolsRequest, options: CallOptions): Promise<AIToolsResult> {
    try {
        const { FunctionCallingConfigMode } = sdk();
        const response = await client(options.apiKey, options.timeoutMs).models.generateContent({
            model: request.model,
            contents: toGeminiContents(request.turns),
            config: {
                ...(request.system ? { systemInstruction: request.system } : {}),
                maxOutputTokens: request.maxOutputTokens,
                ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
                ...(request.tools.length ?
                    {
                        tools: [{ functionDeclarations: request.tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters })) }],
                        toolConfig: { functionCallingConfig: { mode: request.toolChoice === "none" ? FunctionCallingConfigMode.NONE : FunctionCallingConfigMode.AUTO } },
                    } :
                    {}),
            },
        });
        const content = response.candidates?.[0]?.content;
        const toolCalls = (response.functionCalls ?? [])
            .filter((c) => c.name)
            .map((c) => ({ ...(c.id ? { id: c.id } : {}), name: c.name as string, args: (c.args ?? {}) as Record<string, unknown> }));
        // Visible text only (not hidden "thought" parts).
        const text = (content?.parts ?? []).filter((p) => typeof p.text === "string" && !p.thought).map((p) => p.text).join("");
        const usage = response.usageMetadata;
        return {
            text,
            toolCalls,
            ...(content ? { raw: content } : {}),
            usage: {
                inputTokens: usage?.promptTokenCount ?? 0,
                outputTokens: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
            },
            model: request.model,
            provider: "gemini",
        };
    } catch (error) {
        throw toProviderError(error);
    }
}

export const geminiProvider: AIProvider = {
    id: "gemini",
    search,
    generateWithTools,
    generateText: (request, options) => generate(request, options),
    async generateStructured<T>(request: AIRequest, spec: StructuredSpec<T>, options: CallOptions): Promise<StructuredAIResult<T>> {
        const result = await generate(request, options, toProviderJsonSchema(spec));
        return { ...result, data: parseStructured(result.text, spec) };
    },
    async validateKey(apiKey, timeoutMs) {
        try {
            await client(apiKey, timeoutMs).models.list({ config: { pageSize: 1 } });
        } catch (error) {
            throw toProviderError(error);
        }
    },
};
