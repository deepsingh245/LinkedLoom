import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";
import { FirebaseFunctions } from "./functions";

/** Mirrors functions/src/linkedin-status.ts. The token itself never leaves the server. */
export interface LinkedInConnectionStatus {
    connected: boolean;
    expiresAt: string | null;
    expired: boolean;
}

export const getLinkedInConnectionStatus = async (): Promise<LinkedInConnectionStatus> => {
    const call = httpsCallable<void, LinkedInConnectionStatus>(functions, FirebaseFunctions.GET_LINKEDIN_CONNECTION_STATUS);
    return (await call()).data;
};

/** Days until a LinkedIn token expires (rounded down, never negative), or null when unknown. */
export function daysUntil(expiresAt: string | null, now = Date.now()): number | null {
    if (!expiresAt) return null;
    const ms = Date.parse(expiresAt) - now;
    if (!Number.isFinite(ms)) return null;
    return Math.max(0, Math.floor(ms / 86_400_000));
}

/** Mirrors functions/src/ops/summary.ts (admin only). */
export interface OpsSummary {
    generatedAt: string;
    runs: {
        last24h: Record<string, number>;
        last7d: Record<string, number>;
        failureRate24h: number;
        recentFailures: Array<{ workspaceId: string; id: string; status: string; personaName?: string; reason?: string; at: string }>;
    };
    spend: {
        last24hUsd: number;
        last7dUsd: number;
        byDay: Array<{ day: string; usd: number; calls: number; errors: number }>;
        byFeature7d: Array<{ feature: string; usd: number; calls: number }>;
    };
    publishing: {
        problems: Record<string, number>;
        problems24h: number;
        recent: Array<{ id: string; status: string; error?: string; at: string }>;
        heartbeat: { lastRunAt: string | null; minutesAgo: number | null };
    };
    credits: { stuckReservations: number };
    truncated: boolean;
}

export const getOpsSummary = async (): Promise<OpsSummary> => {
    const call = httpsCallable<void, OpsSummary>(functions, FirebaseFunctions.GET_OPS_SUMMARY);
    return (await call()).data;
};
