import type { Post } from "@/types";
import { isOverdue, normalizeStatus, toMs } from "./status";

/**
 * One home per post, so tab counts always add up to the total:
 * - attention: failed, missed, partly published, unconfirmed, retrying, or overdue (the scheduler hasn't published it)
 * - scheduled: waiting in the queue (or being published right now)
 * - published
 * - drafts: everything else (DRAFT and unknown legacy statuses)
 */
export type PostBucket = "drafts" | "scheduled" | "published" | "attention";

type PostLike = Pick<Post, "status" | "scheduledFor" | "nextAttemptAt" | "publishedAt" | "date" | "createdAt">;

const ATTENTION = new Set(["FAILED", "MISSED", "PARTIAL", "RECONCILIATION_REQUIRED", "RETRY_PENDING"]);

export function postBucket(post: PostLike, now = Date.now()): PostBucket {
    const status = normalizeStatus(post.status);
    if (ATTENTION.has(status) || isOverdue(post, now)) return "attention";
    if (status === "SCHEDULED" || status === "PUBLISHING") return "scheduled";
    if (status === "PUBLISHED") return "published";
    return "drafts";
}

/** When a published post went out. Older posts have no publishedAt, so fall back to their scheduled or created time. */
export function publishedAtMs(post: PostLike): number | undefined {
    if (normalizeStatus(post.status) !== "PUBLISHED") return undefined;
    return toMs(post.publishedAt) ?? toMs(post.scheduledFor) ?? toMs(post.date) ?? toMs(post.createdAt);
}

export interface PostDate {
    /** What the date means for this post. */
    label: "Scheduled for" | "Was due" | "Published" | "Created";
    ms?: number;
    /** True when the time of day matters (queued posts), so it is shown with the time zone. */
    withTime: boolean;
}

/** The date a person cares about for a post in its current state (not always its creation date). */
export function relevantDate(post: PostLike & Pick<Post, "updatedAt">): PostDate {
    const status = normalizeStatus(post.status);
    if (status === "PUBLISHED") return { label: "Published", ms: publishedAtMs(post), withTime: false };
    const scheduled = toMs(post.scheduledFor);
    if (scheduled !== undefined && ["SCHEDULED", "PUBLISHING", "RETRY_PENDING"].includes(status)) return { label: "Scheduled for", ms: scheduled, withTime: true };
    if (scheduled !== undefined && ["MISSED", "FAILED", "PARTIAL", "RECONCILIATION_REQUIRED"].includes(status)) return { label: "Was due", ms: scheduled, withTime: true };
    return { label: "Created", ms: toMs(post.createdAt) ?? toMs(post.date), withTime: false };
}

/** Local midnight `days` days before `now` (0 = today). */
function startOfDay(now: number, daysAgo = 0) {
    const date = new Date(now);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - daysAgo);
    return date.getTime();
}

export interface PostSummary {
    total: number;
    drafts: number;
    scheduled: number;
    published: number;
    attention: number;
    /** Published in the last 7 days including today (local calendar days). */
    publishedThisWeek: number;
    /** Queued posts still ahead, soonest first. */
    upcoming: Post[];
}

export function summarizePosts(posts: Post[], now = Date.now()): PostSummary {
    const weekStart = startOfDay(now, 6);
    const summary: PostSummary = { total: posts.length, drafts: 0, scheduled: 0, published: 0, attention: 0, publishedThisWeek: 0, upcoming: [] };
    for (const post of posts) {
        const bucket = postBucket(post, now);
        summary[bucket] += 1;
        const publishedMs = publishedAtMs(post);
        if (publishedMs !== undefined && publishedMs >= weekStart && publishedMs <= now) summary.publishedThisWeek += 1;
        const due = toMs(post.scheduledFor);
        if (normalizeStatus(post.status) === "SCHEDULED" && due !== undefined && due >= now) summary.upcoming.push(post);
    }
    summary.upcoming.sort((a, b) => (toMs(a.scheduledFor) ?? 0) - (toMs(b.scheduledFor) ?? 0));
    return summary;
}

type MetricPost = PostLike & Pick<Post, "views" | "likes" | "comments" | "shares">;

export interface EngagementTotals {
    /** null = no published post reports this metric yet (unknown, not zero). */
    views: number | null;
    interactions: number | null;
    likes: number | null;
    /** Interactions per view in %, or null when views aren't reported. */
    rate: number | null;
}

const reported = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export function engagementTotals(posts: MetricPost[]): EngagementTotals {
    const published = posts.filter((post) => normalizeStatus(post.status) === "PUBLISHED");
    const sum = (pick: (post: MetricPost) => unknown) => {
        const values = published.map(pick).filter(reported);
        return values.length ? values.reduce((total, value) => total + value, 0) : null;
    };
    const views = sum((post) => post.views);
    const likes = sum((post) => post.likes);
    const comments = sum((post) => post.comments);
    const shares = sum((post) => post.shares);
    const interactions = likes === null && comments === null && shares === null ? null : (likes ?? 0) + (comments ?? 0) + (shares ?? 0);
    const rate = views && interactions !== null ? (interactions / views) * 100 : null;
    return { views, interactions, likes, rate };
}

/** Posts published within the last `days` local calendar days (including today). */
export function publishedInLast<T extends PostLike>(posts: T[], days: number, now = Date.now()): T[] {
    const start = startOfDay(now, days - 1);
    return posts.filter((post) => {
        const ms = publishedAtMs(post);
        return ms !== undefined && ms >= start && ms <= now;
    });
}

export interface PostEngagement {
    /** null = not reported for this post (different from a real zero). */
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    /** likes + comments + shares, or null when none of them is reported. */
    interactions: number | null;
}

export function postEngagement(post: Pick<Post, "views" | "likes" | "comments" | "shares">): PostEngagement {
    const pick = (value: unknown) => (reported(value) ? value : null);
    const [views, likes, comments, shares] = [pick(post.views), pick(post.likes), pick(post.comments), pick(post.shares)];
    const interactions = likes === null && comments === null && shares === null ? null : (likes ?? 0) + (comments ?? 0) + (shares ?? 0);
    return { views, likes, comments, shares, interactions };
}

export interface DayPoint {
    /** yyyy-mm-dd in local time. */
    key: string;
    /** e.g. "Mon 8". */
    label: string;
    posts: number;
    interactions: number;
}

const pad = (value: number) => String(value).padStart(2, "0");
const keyOf = (ms: number) => {
    const date = new Date(ms);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** Published posts and their interactions per local day, for the last `days` days ending today. */
export function dailyActivity(posts: MetricPost[], days = 7, now = Date.now()): DayPoint[] {
    const points: DayPoint[] = [];
    for (let daysAgo = days - 1; daysAgo >= 0; daysAgo--) {
        const start = startOfDay(now, daysAgo);
        const date = new Date(start);
        // A week reads best as weekdays ("Mon 8"); longer periods as dates ("Dec 8").
        const label = days <= 7
            ? `${date.toLocaleDateString("en-US", { weekday: "short" })} ${date.getDate()}`
            : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
        points.push({ key: keyOf(start), label, posts: 0, interactions: 0 });
    }
    const byKey = new Map(points.map((point) => [point.key, point]));
    for (const post of posts) {
        const ms = publishedAtMs(post);
        if (ms === undefined || ms > now || ms < startOfDay(now, days - 1)) continue;
        const point = byKey.get(keyOf(ms));
        if (!point) continue;
        point.posts += 1;
        point.interactions += (reported(post.likes) ? post.likes : 0) + (reported(post.comments) ? post.comments : 0) + (reported(post.shares) ? post.shares : 0);
    }
    return points;
}
