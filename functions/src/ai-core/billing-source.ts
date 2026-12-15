import { HttpsError } from "firebase-functions/v2/https";
import { availableCredits, nextRefillLabel } from "../billing/credits";
import { findDefaultConnection } from "./connections-store";

/**
 * Who pays for an AI call that has no pinned key ("workspace default"):
 *   1. LinkedLoom credits, while the workspace has enough (the free monthly credits come first);
 *   2. otherwise the workspace's default key (a Google Gemini key the user added);
 *   3. otherwise the call stops with one clear message.
 * Personas can instead pin a key (`connectionId`) or choose "credits only"; those never reach this file.
 */
export type BillingChoice = { mode: "managed" } | { mode: "byok"; connectionId: string };

/** `details.kind` of the error below, so screens can add links (AI keys, Contact) and workflows can stop politely. */
export const OUT_OF_CREDITS_KIND = "out_of_credits";

export function outOfCreditsError(opts: { keyProblem?: string; images?: boolean; now?: Date } = {}): HttpsError {
    const refill = nextRefillLabel(opts.now);
    const message = opts.images ?
        `You're out of AI credits. Image generation uses LinkedLoom credits (your own AI key can't be used for images), which refill on ${refill}. Need more credits? Contact us.` :
        opts.keyProblem ?
        `You're out of AI credits and your default AI key isn't working (${opts.keyProblem}). Fix it under AI keys, or wait for your free credits to refill on ${refill}. Need more credits? Contact us.` :
        `You're out of AI credits. Add your own Google Gemini key under AI keys to keep going, or wait for your free credits to refill on ${refill}. Need more credits? Contact us.`;
    return new HttpsError("resource-exhausted", message, { kind: OUT_OF_CREDITS_KIND, refillOn: refill, keyProblem: !!opts.keyProblem });
}

/** The default key as a billing choice, or the out-of-credits error (no default, or it is no longer working). */
export async function resolveDefaultKey(workspaceId: string): Promise<{ mode: "byok"; connectionId: string }> {
    const connection = await findDefaultConnection(workspaceId);
    if (!connection) throw outOfCreditsError();
    if (connection.status !== "active") throw outOfCreditsError({ keyProblem: "the provider rejected it" });
    return { mode: "byok", connectionId: connection.id };
}

/** Credits first; when the workspace can't cover `needCredits`, the default key; otherwise the out-of-credits error. */
export async function resolveBilling(workspaceId: string, opts: { needCredits: number }): Promise<BillingChoice> {
    if ((await availableCredits(workspaceId)) >= Math.max(1, opts.needCredits)) return { mode: "managed" };
    return resolveDefaultKey(workspaceId);
}

/** True for the "balance too low" error from reserveCredits (not a persona's own monthly limit). */
export function isInsufficientCredits(error: unknown): boolean {
    return error instanceof HttpsError && error.code === "resource-exhausted" && (error.details as { kind?: string } | undefined)?.kind === "insufficient_credits";
}

/**
 * How a persona pays, as RunContext fields: a pinned key, "credits only" (neither field), or the workspace default
 * (credits first, then the default key). Personas saved before this existed have no `billing`, which means the default.
 */
export function personaBilling(ai: { connectionId?: string; billing?: "default" | "credits" }): { connectionId?: string; billing?: "auto" } {
    if (ai.connectionId) return { connectionId: ai.connectionId };
    if (ai.billing === "credits") return {};
    return { billing: "auto" };
}
