import { getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { requireUid } from "./shared/callable";
import { enforceRateLimit } from "./shared/rate-limit";

/**
 * Whether the user's LinkedIn connection works and when it expires, for the "reconnect soon" banner.
 * The token itself stays server-side (users/{uid}/connections is closed to clients).
 * Standard LinkedIn apps get no refresh token, so the only fix for an expiring token is reconnecting.
 */

export interface LinkedInConnectionStatus {
    connected: boolean;
    /** ISO time the access token expires, if LinkedIn told us. */
    expiresAt: string | null;
    expired: boolean;
}

/** Stored expiry (Timestamp / Date / ISO / ms) → epoch ms, or null. */
export function expiryMs(value: unknown): number | null {
    if (!value) return null;
    const v = value as { toDate?: () => Date };
    const ms = typeof v.toDate === "function" ? v.toDate().getTime()
        : value instanceof Date ? value.getTime()
            : typeof value === "number" ? value
                : Date.parse(String(value));
    return Number.isFinite(ms) ? ms : null;
}

export function connectionStatus(data: Record<string, unknown> | undefined, now = Date.now()): LinkedInConnectionStatus {
    if (!data?.accessToken) return { connected: false, expiresAt: null, expired: false };
    const ms = expiryMs(data.expiresAt);
    return { connected: true, expiresAt: ms === null ? null : new Date(ms).toISOString(), expired: ms !== null && ms <= now };
}

export const getLinkedInConnectionStatus = onCall(async (request): Promise<LinkedInConnectionStatus> => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "read");
    const snap = await getFirestore().collection("users").doc(uid).collection("connections").doc("linkedin").get();
    return connectionStatus(snap.data());
});
