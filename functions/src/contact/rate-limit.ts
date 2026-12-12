import { createHash } from "node:crypto";

export const CONTACT_RATE = {
    perHour: 5,
    perDay: 20,
} as const;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * Sliding-window limit over the sender's recent submission times (ms).
 * Returns whether one more is allowed and the timestamps worth keeping (last 24 h, plus this one when allowed).
 */
export function checkContactRate(previous: number[], now: number): { allowed: boolean; keep: number[] } {
    const recent = previous.filter((at) => Number.isFinite(at) && at > now - DAY_MS && at <= now);
    const lastHour = recent.filter((at) => at > now - HOUR_MS).length;
    const allowed = lastHour < CONTACT_RATE.perHour && recent.length < CONTACT_RATE.perDay;
    return { allowed, keep: allowed ? [...recent, now] : recent };
}

/** Stable, non-reversible key for a sender: the uid when signed in, otherwise the client IP. Raw values are never stored. */
export function senderKey(input: { uid?: string | null; ip?: string | null }, salt: string): string {
    const raw = input.uid ? `uid:${input.uid}` : `ip:${(input.ip || "unknown").trim()}`;
    return createHash("sha256").update(`${salt}|${raw}`).digest("hex").slice(0, 40);
}

/** First address in X-Forwarded-For (set by Google's front end), falling back to the socket address. */
export function clientIp(headers: Record<string, string | string[] | undefined>, socketIp?: string | null): string | null {
    const forwarded = headers["x-forwarded-for"];
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim();
    return first || socketIp || null;
}
