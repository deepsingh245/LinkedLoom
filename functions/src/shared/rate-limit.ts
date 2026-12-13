import { getFirestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

/**
 * Per-user burst protection for callables that don't spend AI money (those already have daily caps in
 * ai-core/usage.ts). A fixed window kept in one server-only doc per user and bucket: rateLimits/{uid}_{bucket}
 * (no client rule matches it). Limits are generous: they stop scripts and runaway loops, not people.
 */

export interface RateLimit {
    limit: number;
    windowSec: number;
}

const envLimit = (name: string, fallback: number) => {
    const value = Number(process.env[name]);
    return Number.isFinite(value) && value >= 0 ? value : fallback;
};

/** Named limits. Set a RATE_LIMIT_* env var to 0 to turn one off. */
export const RATE_LIMITS = {
    /** Creating/editing personas, context files, AI keys, settings. */
    write: { limit: envLimit("RATE_LIMIT_WRITES_PER_MIN", 60), windowSec: 60 },
    /** Approve/schedule/unschedule and run control (start, cancel, retry). */
    action: { limit: envLimit("RATE_LIMIT_ACTIONS_PER_MIN", 30), windowSec: 60 },
    /** Anything that posts to LinkedIn right away. */
    publish: { limit: envLimit("RATE_LIMIT_PUBLISH_PER_MIN", 10), windowSec: 60 },
    /** Read-only lookups that still cost a function call (previews, status). */
    read: { limit: envLimit("RATE_LIMIT_READS_PER_MIN", 120), windowSec: 60 },
} satisfies Record<string, RateLimit>;

export type RateBucket = keyof typeof RATE_LIMITS;

export const RATE_LIMIT_MESSAGE = "Too many requests. Wait a minute and try again.";

/** Pure window logic (unit-tested): what to store next, and whether this call is allowed. */
export function nextWindow(
    previous: { windowStart?: number; count?: number } | undefined,
    now: number,
    rule: RateLimit
): { allowed: boolean; windowStart: number; count: number } {
    const fresh = !previous?.windowStart || now - previous.windowStart >= rule.windowSec * 1000 || now < previous.windowStart;
    if (fresh) return { allowed: true, windowStart: now, count: 1 };
    const count = previous.count ?? 0;
    if (count >= rule.limit) return { allowed: false, windowStart: previous.windowStart!, count };
    return { allowed: true, windowStart: previous.windowStart!, count: count + 1 };
}

/** Throws resource-exhausted when `uid` has used up `bucket` for the current window. */
export async function enforceRateLimit(uid: string, bucket: RateBucket, rule: RateLimit = RATE_LIMITS[bucket]): Promise<void> {
    if (!rule.limit) return;
    const ref = getFirestore().collection("rateLimits").doc(`${uid}_${bucket}`);
    const allowed = await getFirestore().runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const next = nextWindow(snap.data() as { windowStart?: number; count?: number } | undefined, Date.now(), rule);
        if (next.allowed) tx.set(ref, { uid, bucket, windowStart: next.windowStart, count: next.count });
        return next.allowed;
    });
    if (!allowed) throw new HttpsError("resource-exhausted", RATE_LIMIT_MESSAGE, { kind: "rate_limited" });
}
