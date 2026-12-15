import type { ZodType } from "zod";

export const PROVIDERS = ["gemini", "openai"] as const;
export type ProviderId = (typeof PROVIDERS)[number];
export type BillingMode = "managed" | "byok";
export type ModelProfile = "economy" | "balanced" | "quality";

export interface TokenUsage {
    inputTokens: number;
    outputTokens: number;
}

export interface AIRequest {
    model: string;
    prompt: string;
    system?: string;
    maxOutputTokens: number;
    temperature?: number;
}

export interface StructuredSpec<T> {
    name: string;
    schema: ZodType<T>;
}

export interface AIResult {
    text: string;
    usage: TokenUsage;
    model: string;
    provider: ProviderId;
    /** Per-request charges that aren't tokens (e.g. Google Search grounding queries), in micro-USD. */
    extraCostMicroUsd?: number;
}

export interface GroundedSource {
    url: string;
    title: string;
}

export interface GroundedResult extends AIResult {
    sources: GroundedSource[];
    queries: string[];
}

export interface StructuredAIResult<T> extends AIResult {
    data: T;
}

export interface CallOptions {
    apiKey: string;
    timeoutMs: number;
}

// ---- Tool (function) calling ----
export interface AIToolDeclaration {
    name: string;
    description: string;
    /** JSON Schema (an object schema) for the arguments. */
    parameters: Record<string, unknown>;
}

export interface AIToolCall {
    id?: string;
    name: string;
    args: Record<string, unknown>;
}

/** One turn of a tool conversation, provider neutral. */
export type AIToolTurn =
    | { role: "user"; text: string }
    /**
     * A model turn. `raw` is the provider's own copy of it and, when present, is sent back unchanged:
     * some models (Gemini 3) require their own tool-call turn, including hidden signatures, to be echoed.
     * It only needs to live for the current request; never store it.
     */
    | { role: "model"; text?: string; toolCalls?: AIToolCall[]; raw?: unknown }
    | { role: "tool"; results: Array<{ name: string; id?: string; result: unknown }> };

export interface AIToolsRequest {
    model: string;
    system?: string;
    turns: AIToolTurn[];
    tools: AIToolDeclaration[];
    maxOutputTokens: number;
    temperature?: number;
    /** "none" forces a plain-text answer (used once the tool budget is spent). Default "auto". */
    toolChoice?: "auto" | "none";
}

export interface AIToolsResult extends AIResult {
    /** Empty when the model answered in text. */
    toolCalls: AIToolCall[];
    /** The model's turn as the provider wants it echoed back (see AIToolTurn). */
    raw?: unknown;
}

export interface AIProvider {
    id: ProviderId;
    generateText(request: AIRequest, options: CallOptions): Promise<AIResult>;
    /** Multi-turn generation with function calling (providers that support it). */
    generateWithTools?(request: AIToolsRequest, options: CallOptions): Promise<AIToolsResult>;
    generateStructured<T>(request: AIRequest, spec: StructuredSpec<T>, options: CallOptions): Promise<StructuredAIResult<T>>;
    /** Web-search-grounded generation (providers that support it). Sources are the pages the answer is based on. */
    search?(request: AIRequest, options: CallOptions): Promise<GroundedResult>;
    /** Cheap call that proves the key works (e.g. list models). Throws ProviderError on failure. */
    validateKey(apiKey: string, timeoutMs: number): Promise<void>;
}

/**
 * Normalised provider failure.
 * - auth: key rejected
 * - rate_limit: provider throttled us
 * - bad_request: our request was invalid (won't succeed on retry)
 * - bad_output: model returned output that doesn't match the schema
 * - ambiguous: timeout/network error after sending; the provider may have processed (and billed) it
 * - unavailable: provider error before processing (5xx)
 */
export type ProviderErrorKind = "auth" | "rate_limit" | "bad_request" | "bad_output" | "ambiguous" | "unavailable";

export class ProviderError extends Error {
    /** `detail` is the provider's own error text (redacted by the caller before it is logged). */
    constructor(public kind: ProviderErrorKind, message: string, public status?: number, public detail?: string) {
        super(message);
        this.name = "ProviderError";
    }
}
