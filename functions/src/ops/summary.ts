import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { POST_STATUS } from "../publishing/types";

/**
 * Operations overview for the owner: research runs, AI spend, publishing problems, scheduler health and stuck
 * credit holds, across all workspaces. Admin-only (custom claim `admin`). Read-only.
 * The aggregation is pure (summarise*) so it is unit-tested without Firestore.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MAX_DOCS = 5000;

/** Post states that need someone to look at them. */
export const PROBLEM_POST_STATUSES: string[] = [POST_STATUS.FAILED, POST_STATUS.MISSED, POST_STATUS.RECONCILIATION_REQUIRED, POST_STATUS.PARTIAL];

export interface RunRow {
    workspaceId: string;
    id: string;
    status: string;
    trigger?: string;
    personaName?: string;
    reason?: string;
    createdAtMs: number;
}

export interface UsageRow {
    costMicroUsd: number;
    credits: number;
    status?: string;
    feature?: string;
    createdAtMs: number;
}

export interface PostRow {
    id: string;
    status: string;
    error?: string;
    updatedAtMs: number;
}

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
    /** True when a list hit its read cap, so numbers may be undercounted. */
    truncated: boolean;
}

const usd = (micro: number) => Math.round(micro / 10_000) / 100;
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function countBy<T>(items: T[], key: (t: T) => string): Record<string, number> {
    return items.reduce<Record<string, number>>((acc, item) => {
        const k = key(item);
        acc[k] = (acc[k] ?? 0) + 1;
        return acc;
    }, {});
}

export function summariseRuns(rows: RunRow[], now: number): OpsSummary["runs"] {
    const day = rows.filter((r) => r.createdAtMs >= now - DAY);
    const finished24 = day.filter((r) => ["completed", "partial", "failed"].includes(r.status));
    const failed24 = finished24.filter((r) => r.status === "failed").length;
    return {
        last24h: countBy(day, (r) => r.status),
        last7d: countBy(rows, (r) => r.status),
        failureRate24h: finished24.length ? Math.round((failed24 / finished24.length) * 100) / 100 : 0,
        recentFailures: rows
            .filter((r) => r.status === "failed" || r.status === "partial")
            .sort((a, b) => b.createdAtMs - a.createdAtMs)
            .slice(0, 20)
            .map((r) => ({ workspaceId: r.workspaceId, id: r.id, status: r.status, personaName: r.personaName, reason: r.reason, at: new Date(r.createdAtMs).toISOString() })),
    };
}

export function summariseSpend(rows: UsageRow[], now: number): OpsSummary["spend"] {
    const days = new Map<string, { micro: number; calls: number; errors: number }>();
    for (let i = 6; i >= 0; i--) days.set(dayKey(now - i * DAY), { micro: 0, calls: 0, errors: 0 });
    const features = new Map<string, { micro: number; calls: number }>();
    let micro24 = 0;
    let micro7 = 0;
    for (const r of rows) {
        micro7 += r.costMicroUsd;
        if (r.createdAtMs >= now - DAY) micro24 += r.costMicroUsd;
        const d = days.get(dayKey(r.createdAtMs));
        if (d) {
            d.micro += r.costMicroUsd;
            d.calls += 1;
            if (r.status && r.status !== "ok") d.errors += 1;
        }
        const f = features.get(r.feature ?? "other") ?? { micro: 0, calls: 0 };
        f.micro += r.costMicroUsd;
        f.calls += 1;
        features.set(r.feature ?? "other", f);
    }
    return {
        last24hUsd: usd(micro24),
        last7dUsd: usd(micro7),
        byDay: Array.from(days, ([day, v]) => ({ day, usd: usd(v.micro), calls: v.calls, errors: v.errors })),
        byFeature7d: Array.from(features, ([feature, v]) => ({ feature, usd: usd(v.micro), calls: v.calls })).sort((a, b) => b.usd - a.usd),
    };
}

export function summarisePublishing(posts: PostRow[], heartbeatMs: number | null, now: number): OpsSummary["publishing"] {
    return {
        problems: countBy(posts, (p) => p.status),
        problems24h: posts.filter((p) => p.updatedAtMs >= now - DAY).length,
        recent: posts
            .slice()
            .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
            .slice(0, 20)
            .map((p) => ({ id: p.id, status: p.status, error: p.error, at: new Date(p.updatedAtMs).toISOString() })),
        heartbeat: {
            lastRunAt: heartbeatMs === null ? null : new Date(heartbeatMs).toISOString(),
            minutesAgo: heartbeatMs === null ? null : Math.round((now - heartbeatMs) / 60_000),
        },
    };
}

const toMs = (value: unknown): number => {
    const v = value as { toMillis?: () => number } | undefined;
    if (typeof v?.toMillis === "function") return v.toMillis();
    if (value instanceof Date) return value.getTime();
    if (typeof value === "number") return value;
    const parsed = Date.parse(String(value ?? ""));
    return Number.isFinite(parsed) ? parsed : 0;
};

/** Read everything the summary needs. Exported for the alerts job and the process tests. */
export async function buildOpsSummary(now = Date.now()): Promise<OpsSummary> {
    const db = getFirestore();
    const since7d = Timestamp.fromMillis(now - 7 * DAY);
    const [runsSnap, usageSnap, postsSnap, heartbeatSnap, stuck] = await Promise.all([
        db.collectionGroup("workflowRuns").where("createdAt", ">=", since7d).limit(MAX_DOCS).get(),
        db.collectionGroup("usageRecords").where("createdAt", ">=", since7d).limit(MAX_DOCS).get(),
        db.collection("posts").where("status", "in", PROBLEM_POST_STATUSES).limit(500).get(),
        db.doc("system/publisher").get(),
        db.collectionGroup("creditReservations").where("status", "==", "held").where("expiresAt", "<=", Timestamp.fromMillis(now)).count().get(),
    ]);

    const runs: RunRow[] = runsSnap.docs.map((d) => {
        const x = d.data();
        return {
            workspaceId: d.ref.parent.parent?.id ?? "",
            id: d.id,
            status: String(x.status ?? "unknown"),
            trigger: x.trigger,
            personaName: x.personaName,
            reason: typeof x.reason === "string" ? x.reason.slice(0, 300) : undefined,
            createdAtMs: toMs(x.createdAt),
        };
    });
    const usage: UsageRow[] = usageSnap.docs.map((d) => {
        const x = d.data();
        return { costMicroUsd: Number(x.costMicroUsd ?? 0), credits: Number(x.credits ?? 0), status: x.status, feature: x.feature, createdAtMs: toMs(x.createdAt) };
    });
    const posts: PostRow[] = postsSnap.docs.map((d) => {
        const x = d.data();
        const error = typeof x.error === "string" ? x.error : typeof x.error?.message === "string" ? x.error.message : undefined;
        return { id: d.id, status: String(x.status), error: error?.slice(0, 300), updatedAtMs: toMs(x.updatedAt ?? x.scheduledFor) };
    });
    const heartbeat = heartbeatSnap.exists ? toMs(heartbeatSnap.data()?.lastRunAt) || null : null;

    return {
        generatedAt: new Date(now).toISOString(),
        runs: summariseRuns(runs, now),
        spend: summariseSpend(usage, now),
        publishing: summarisePublishing(posts, heartbeat, now),
        credits: { stuckReservations: stuck.data().count },
        truncated: runsSnap.size >= MAX_DOCS || usageSnap.size >= MAX_DOCS || postsSnap.size >= 500,
    };
}

export const getOpsSummary = onCall(async (request) => {
    if (request.auth?.token.admin !== true) throw new HttpsError("permission-denied", "Admins only.");
    return buildOpsSummary();
});
