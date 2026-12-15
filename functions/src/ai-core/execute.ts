import { randomUUID } from "crypto";
import { HttpsError } from "firebase-functions/v2/https";
import { logger } from "firebase-functions/v2";
import { releaseReservation, reserveCredits, settleReservation } from "../billing/credits";
import { isInsufficientCredits, resolveBilling, resolveDefaultKey } from "./billing-source";
import { markConnectionInvalid, resolveConnectionKey } from "./connections-store";
import { costMicroUsd, estimateMaxCredits, microUsdToCredits, PRICE_VERSION } from "./pricing";
import { getProvider } from "./providers";
import { isMockEnabled } from "./providers/mock";
import { errorMessage, redact } from "./redact";
import { DEFAULT_MANAGED_PROVIDER, resolveModel } from "./registry";
import { consumeDailyQuota, recordUsage, UsageStatus } from "./usage";
import {
    AIRequest,
    AIResult,
    AIToolDeclaration,
    AIToolsResult,
    AIToolTurn,
    BillingMode,
    GroundedResult,
    ModelProfile,
    ProviderError,
    ProviderId,
    StructuredAIResult,
    StructuredSpec,
} from "./types";

const TIMEOUT_MS = 60_000;
const BYOK_DAILY_CALLS = Number(process.env.BYOK_DAILY_CALL_CAP || 200);

export interface RunContext {
    workspaceId: string;
    uid: string;
    /** e.g. "editor.generatePost", "autopilot.testGenerate" */
    feature: string;
    personaId?: string;
    /** BYOK connection pinned by the caller (a persona's chosen key). */
    connectionId?: string;
    /**
     * "auto" (no pinned key): LinkedLoom credits while the workspace has them, then the workspace's default key, else stop
     * (billing-source.ts). Omitted and no `connectionId` = LinkedLoom credits only.
     */
    billing?: "auto";
    modelProfile?: ModelProfile;
    /** Pin an exact managed model (editor keeps its current model). */
    managedModel?: { provider: ProviderId; model: string };
    /** Managed calls only: charge credits (Autopilot) or just meter (existing editor features). */
    chargeCredits: boolean;
    personaMonthlyLimit?: number;
    /** Optional per-workspace daily cap for this feature. */
    dailyCap?: { bucket: string; cap: number; message: string };
    idempotencyKey?: string;
}

export interface RunPrompt {
    /** Upper bound of non-token charges (e.g. grounding queries) so the credit reservation covers them. */
    extraMaxCostMicroUsd?: number;
    prompt: string;
    system?: string;
    maxOutputTokens: number;
    temperature?: number;
}

export interface RunMeta {
    provider: ProviderId;
    model: string;
    billingMode: BillingMode;
    credits: number;
    idempotencyKey: string;
}

const MANAGED_KEYS: Record<ProviderId, string> = { gemini: "GEMINI_API_KEY", openai: "OPENAI_API_KEY" };

function managedKey(provider: ProviderId): string {
    const key = process.env[MANAGED_KEYS[provider]];
    if (key) return key;
    if (isMockEnabled()) return "mock-managed-key";
    throw new HttpsError("failed-precondition", `${MANAGED_KEYS[provider]} is not configured.`);
}

function toHttpsError(error: ProviderError, billingMode: BillingMode): HttpsError {
    switch (error.kind) {
    case "auth":
        return billingMode === "byok" ?
            new HttpsError("failed-precondition", "Your AI provider rejected the API key. Test or replace the connection.") :
            new HttpsError("internal", "AI service configuration error.");
    // `details.kind` lets workflow code tell a transient provider problem (retry) from our own limits (stop).
    case "rate_limit":
        return new HttpsError("resource-exhausted", "The AI provider is busy or out of quota. Please try again shortly.", { kind: "provider_rate_limit" });
    case "ambiguous":
        return new HttpsError("deadline-exceeded", "The AI request timed out. Please try again.", { kind: "provider_timeout" });
    case "bad_output":
        return new HttpsError("internal", "The AI returned an unexpected response. Please try again.", { kind: "bad_output" });
    default:
        return new HttpsError("internal", "The AI request failed. Please try again.", { kind: "provider_unavailable" });
    }
}

async function run<R extends AIResult>(
    ctx: RunContext,
    prompt: RunPrompt,
    call: (provider: ReturnType<typeof getProvider>, request: AIRequest, apiKey: string) => Promise<R>
): Promise<R & { meta: RunMeta }> {
    const idempotencyKey = ctx.idempotencyKey ?? randomUUID();

    // 1. Credentials + model
    const promptChars = prompt.prompt.length + (prompt.system?.length ?? 0);
    let provider!: ProviderId;
    let apiKey!: string;
    let billingMode!: BillingMode;
    let model!: string;
    let keyId: string | undefined;
    const useKey = async (connectionId: string) => {
        const resolved = await resolveConnectionKey(ctx.workspaceId, connectionId);
        provider = resolved.provider;
        apiKey = resolved.apiKey;
        billingMode = "byok";
        keyId = connectionId;
        model = resolveModel(provider, ctx.modelProfile ?? "balanced").id;
    };
    const useCredits = () => {
        provider = ctx.managedModel?.provider ?? DEFAULT_MANAGED_PROVIDER;
        model = ctx.managedModel?.model ?? resolveModel(provider, ctx.modelProfile ?? "balanced").id;
        apiKey = managedKey(provider);
        billingMode = "managed";
        keyId = undefined;
    };
    const auto = !ctx.connectionId && ctx.billing === "auto";
    if (ctx.connectionId) {
        await useKey(ctx.connectionId);
    } else if (auto) {
        // Credits first (the free monthly credits), then the default key, else stop.
        const managedProvider = ctx.managedModel?.provider ?? DEFAULT_MANAGED_PROVIDER;
        const managedModelId = ctx.managedModel?.model ?? resolveModel(managedProvider, ctx.modelProfile ?? "balanced").id;
        const needCredits = ctx.chargeCredits ?
            estimateMaxCredits(managedModelId, promptChars, prompt.maxOutputTokens) + microUsdToCredits(prompt.extraMaxCostMicroUsd ?? 0) :
            1;
        const choice = await resolveBilling(ctx.workspaceId, { needCredits });
        if (choice.mode === "byok") await useKey(choice.connectionId);
        else useCredits();
    } else {
        useCredits();
    }

    // 2. Quotas (abuse protection; BYOK still uses our infrastructure)
    if (ctx.dailyCap) await consumeDailyQuota(ctx.workspaceId, ctx.dailyCap.bucket, ctx.dailyCap.cap, ctx.dailyCap.message);
    if (billingMode === "byok") {
        await consumeDailyQuota(ctx.workspaceId, "byok", BYOK_DAILY_CALLS, "Daily AI call limit for your own keys reached. Try again tomorrow.");
    }

    // 3. Reserve credits for the worst case
    let reservationId: string | undefined;
    if (billingMode === "managed" && ctx.chargeCredits) {
        try {
            reservationId = await reserveCredits(ctx.workspaceId, {
                amount: estimateMaxCredits(model, promptChars, prompt.maxOutputTokens) + microUsdToCredits(prompt.extraMaxCostMicroUsd ?? 0),
                idempotencyKey,
                feature: ctx.feature,
                personaId: ctx.personaId,
                personaMonthlyLimit: ctx.personaMonthlyLimit,
            });
        } catch (error) {
            // The balance dropped between the check and the hold (another request used it): pay with the default key instead.
            if (!(auto && isInsufficientCredits(error))) throw error;
            const fallback = await resolveDefaultKey(ctx.workspaceId);
            await useKey(fallback.connectionId);
            await consumeDailyQuota(ctx.workspaceId, "byok", BYOK_DAILY_CALLS, "Daily AI call limit for your own keys reached. Try again tomorrow.");
        }
    }

    const base = {
        feature: ctx.feature,
        uid: ctx.uid,
        ...(ctx.personaId ? { personaId: ctx.personaId } : {}),
        provider,
        model,
        billingMode,
        priceVersion: PRICE_VERSION,
        ...(reservationId ? { reservationId } : {}),
    };

    // 4. Call the provider
    const request: AIRequest = { model, prompt: prompt.prompt, system: prompt.system, maxOutputTokens: prompt.maxOutputTokens, temperature: prompt.temperature };
    let result: R;
    try {
        result = await call(getProvider(provider), request, apiKey);
    } catch (error) {
        const providerError = error instanceof ProviderError ? error : new ProviderError("ambiguous", errorMessage(error, [apiKey]));
        // Never charge on failure. Ambiguous outcomes are absorbed by us and flagged for reconciliation.
        if (reservationId) await releaseReservation(ctx.workspaceId, reservationId, providerError.kind);
        // The provider rejected the user's own key: mark it, so AI keys and the billing rule see it too.
        if (keyId && providerError.kind === "auth") {
            await markConnectionInvalid(ctx.workspaceId, keyId, "The provider rejected this API key.").catch(() => undefined);
        }
        const status: UsageStatus = providerError.kind === "ambiguous" ? "ambiguous" : "failed";
        // Failures get their own record id: a retry of the same operation can then record its success under the key.
        await recordUsage(ctx.workspaceId, `${idempotencyKey}~${status}-${Date.now()}`, {
            ...base,
            usage: { inputTokens: 0, outputTokens: 0 },
            costMicroUsd: 0,
            credits: 0,
            status,
            error: `${providerError.kind}: ${errorMessage(providerError, [apiKey])}`,
        });
        logger.warn("AI call failed", {
            feature: ctx.feature, provider, model, billingMode, kind: providerError.kind, workspaceId: ctx.workspaceId,
            ...(providerError.status ? { status: providerError.status } : {}),
            ...(providerError.detail ? { detail: redact(providerError.detail, [apiKey]).slice(0, 400) } : {}),
        });
        throw toHttpsError(providerError, billingMode);
    }

    // 5. Settle actual cost + meter
    const cost = costMicroUsd(model, result.usage) + (result.extraCostMicroUsd ?? 0);
    const credits = reservationId ? await settleReservation(ctx.workspaceId, reservationId, microUsdToCredits(cost)) : 0;
    await recordUsage(ctx.workspaceId, idempotencyKey, { ...base, usage: result.usage, costMicroUsd: cost, credits, status: "ok" });

    return { ...result, meta: { provider, model, billingMode, credits, idempotencyKey } };
}

export function runAI(ctx: RunContext, prompt: RunPrompt) {
    return run(ctx, prompt, (provider, request, apiKey) => provider.generateText(request, { apiKey, timeoutMs: TIMEOUT_MS }));
}

/** Web-search grounded generation (Gemini). Callers should check the persona's provider first; this fails cleanly otherwise. */
export function runAIGrounded(ctx: RunContext, prompt: RunPrompt): Promise<GroundedResult & { meta: RunMeta }> {
    return run(ctx, prompt, (provider, request, apiKey) => {
        if (!provider.search) throw new ProviderError("bad_request", `${provider.id} doesn't support web search grounding.`);
        return provider.search(request, { apiKey, timeoutMs: TIMEOUT_MS });
    });
}

export function runAIStructured<T>(ctx: RunContext, prompt: RunPrompt, spec: StructuredSpec<T>): Promise<StructuredAIResult<T> & { meta: RunMeta }> {
    return run(ctx, prompt, (provider, request, apiKey) => provider.generateStructured(request, spec, { apiKey, timeoutMs: TIMEOUT_MS }));
}

export interface ToolConversation {
    turns: AIToolTurn[];
    tools: AIToolDeclaration[];
    toolChoice?: "auto" | "none";
}

/**
 * One model step of a tool-calling conversation (Gemini function calling). Shares quota, usage records and
 * credit handling with every other AI call. A caller looping over several steps in one user turn should set
 * `ctx.dailyCap` on the first step only (each step is one call) and give each step its own idempotency key.
 */
export function runAITools(ctx: RunContext, prompt: Omit<RunPrompt, "prompt">, conversation: ToolConversation): Promise<AIToolsResult & { meta: RunMeta }> {
    // Only used to size a credit reservation; the real conversation travels in `conversation`.
    const sizeProxy = conversation.turns.map((t) => (t.role === "user" ? t.text : t.role === "model" ? t.text ?? "" : JSON.stringify(t.results))).join("\n");
    return run(ctx, { ...prompt, prompt: sizeProxy }, (provider, request, apiKey) => {
        if (!provider.generateWithTools) throw new ProviderError("bad_request", `${provider.id} doesn't support tool calling.`);
        return provider.generateWithTools(
            {
                model: request.model,
                system: request.system,
                turns: conversation.turns,
                tools: conversation.tools,
                maxOutputTokens: request.maxOutputTokens,
                temperature: request.temperature,
                toolChoice: conversation.toolChoice,
            },
            { apiKey, timeoutMs: TIMEOUT_MS }
        );
    });
}
