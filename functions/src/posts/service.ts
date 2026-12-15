import { Firestore, getFirestore, Timestamp } from "firebase-admin/firestore";

/**
 * Server-side post helpers (used by Ask LinkedLoom). Posts are written by the browser SDK elsewhere, so these
 * mirror what `firestore.rules` lets a client do: only DRAFT/SCHEDULED, never publish state or Autopilot links,
 * never a post that is being (or has been) published. Bucket logic mirrors `lib/posts/counts.ts`.
 */

export const POST_MAX_LENGTH = 3000;
const MAX_SCAN = 500;
const OVERDUE_AFTER_MS = 30 * 60_000;
const MAX_SCHEDULE_AHEAD_MS = 365 * 24 * 3600_000;
const MIN_SCHEDULE_LEAD_MS = 60_000;

export type PostBucket = "drafts" | "scheduled" | "published" | "attention";

export type PostServiceErrorCode = "invalid" | "not_found" | "not_editable";

export class PostServiceError extends Error {
    constructor(readonly code: PostServiceErrorCode, message: string) {
        super(message);
        this.name = "PostServiceError";
    }
}

type Raw = Record<string, unknown>;

export const normalizeStatus = (status: unknown): string => String(status ?? "").toUpperCase();

export function toMs(value: unknown): number | undefined {
    if (value === null || value === undefined || value === "") return undefined;
    const v = value as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof v.toDate === "function") return v.toDate().getTime();
    if (typeof v.seconds === "number") return v.seconds * 1000;
    if (typeof v._seconds === "number") return v._seconds * 1000;
    const ms = value instanceof Date ? value.getTime() : typeof value === "number" ? value : Date.parse(String(value));
    return Number.isFinite(ms) ? ms : undefined;
}

const ATTENTION = new Set(["FAILED", "MISSED", "PARTIAL", "RECONCILIATION_REQUIRED", "RETRY_PENDING"]);

export function postBucket(post: Raw, now = Date.now()): PostBucket {
    const status = normalizeStatus(post.status);
    if (ATTENTION.has(status)) return "attention";
    const due = status === "SCHEDULED" ? toMs(post.scheduledFor) : undefined;
    if (due !== undefined && now - due > OVERDUE_AFTER_MS) return "attention";
    if (status === "SCHEDULED" || status === "PUBLISHING") return "scheduled";
    if (status === "PUBLISHED") return "published";
    return "drafts";
}

export interface PostCounts {
    total: number;
    drafts: number;
    scheduled: number;
    published: number;
    attention: number;
    /** True when the account has more posts than were counted. */
    truncated: boolean;
}

export function countPosts(posts: Raw[], now = Date.now()): Omit<PostCounts, "truncated"> {
    const counts = { total: posts.length, drafts: 0, scheduled: 0, published: 0, attention: 0 };
    for (const post of posts) counts[postBucket(post, now)] += 1;
    return counts;
}

export interface PostView {
    id: string;
    /** First part of the text only, so a tool result stays small. */
    preview: string;
    status: string;
    bucket: PostBucket;
    scheduledFor?: string;
    createdAt?: string;
    publishedAt?: string;
    fromAutopilot: boolean;
}

const iso = (ms: number | undefined) => (ms === undefined ? undefined : new Date(ms).toISOString());

export function toPostView(id: string, data: Raw, now = Date.now(), previewChars = 240): PostView {
    const content = typeof data.content === "string" ? data.content : "";
    const view: PostView = {
        id,
        preview: content.length > previewChars ? `${content.slice(0, previewChars).trimEnd()}…` : content,
        status: normalizeStatus(data.status) || "DRAFT",
        bucket: postBucket(data, now),
        fromAutopilot: data.source === "autopilot",
    };
    const scheduledFor = iso(toMs(data.scheduledFor));
    const createdAt = iso(toMs(data.createdAt) ?? toMs(data.date));
    const publishedAt = iso(toMs(data.publishedAt));
    if (scheduledFor) view.scheduledFor = scheduledFor;
    if (createdAt) view.createdAt = createdAt;
    if (publishedAt) view.publishedAt = publishedAt;
    return view;
}

async function loadAll(uid: string, db: Firestore): Promise<Array<{ id: string; data: Raw }>> {
    const snap = await db.collection("posts").where("user_id", "==", uid).limit(MAX_SCAN + 1).get();
    return snap.docs.slice(0, MAX_SCAN).map((d) => ({ id: d.id, data: d.data() as Raw }));
}

export async function getPostCounts(uid: string, db: Firestore = getFirestore(), now = Date.now()): Promise<PostCounts> {
    const snap = await db.collection("posts").where("user_id", "==", uid).limit(MAX_SCAN + 1).get();
    const docs = snap.docs.slice(0, MAX_SCAN).map((d) => d.data() as Raw);
    return { ...countPosts(docs, now), truncated: snap.docs.length > MAX_SCAN };
}

export async function listUserPosts(
    uid: string,
    options: { bucket?: PostBucket; limit?: number } = {},
    db: Firestore = getFirestore(),
    now = Date.now()
): Promise<PostView[]> {
    const limit = Math.min(Math.max(Math.trunc(options.limit ?? 10), 1), 25);
    const all = await loadAll(uid, db);
    const views = all.map((p) => ({ view: toPostView(p.id, p.data, now), sort: toMs(p.data.createdAt) ?? toMs(p.data.date) ?? 0, due: toMs(p.data.scheduledFor) }));
    const wanted = options.bucket ? views.filter((v) => v.view.bucket === options.bucket) : views;
    // Queued posts read best soonest-first; everything else newest-first.
    const queued = options.bucket === "scheduled";
    wanted.sort((a, b) => (queued ? (a.due ?? 0) - (b.due ?? 0) : b.sort - a.sort));
    return wanted.slice(0, limit).map((v) => v.view);
}

/** An ISO-8601 time that carries its own offset ("Z" or "+05:30"), in the future but not absurdly far. */
export function parseScheduleTime(value: string, now = Date.now()): Date {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(value)) {
        throw new PostServiceError("invalid", "Give the time as an ISO 8601 date and time with its time zone, for example 2026-03-02T09:30:00+05:30.");
    }
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) throw new PostServiceError("invalid", "That date and time is not valid.");
    if (ms < now + MIN_SCHEDULE_LEAD_MS) throw new PostServiceError("invalid", "The scheduled time must be in the future.");
    if (ms > now + MAX_SCHEDULE_AHEAD_MS) throw new PostServiceError("invalid", "The scheduled time must be within the next year.");
    return new Date(ms);
}

export function cleanPostContent(content: string): string {
    const text = typeof content === "string" ? content.replace(/\r\n/g, "\n").trim() : "";
    if (!text) throw new PostServiceError("invalid", "The post text is empty.");
    if (text.length > POST_MAX_LENGTH) throw new PostServiceError("invalid", `A LinkedIn post can be at most ${POST_MAX_LENGTH} characters (this one is ${text.length}).`);
    return text;
}

/**
 * Creates a LinkedIn draft in the same shape as the editor, or a scheduled post when `scheduledFor` is given.
 * Never sets publish state, results or Autopilot links.
 */
export async function createDraftPost(
    uid: string,
    input: { content: string; scheduledFor?: string },
    db: Firestore = getFirestore(),
    now = Date.now()
): Promise<PostView> {
    const content = cleanPostContent(input.content);
    const scheduled = input.scheduledFor ? parseScheduleTime(input.scheduledFor, now) : undefined;
    const data: Raw = {
        content,
        platforms: ["linkedin"],
        mediaUrls: [],
        imageUrl: null,
        status: scheduled ? "SCHEDULED" : "DRAFT",
        user_id: uid,
        date: new Date(now).toISOString(),
        linkedinUrn: "",
        versions: [],
        createdAt: Timestamp.fromMillis(now),
        updatedAt: Timestamp.fromMillis(now),
        ...(scheduled ? { scheduledFor: Timestamp.fromDate(scheduled) } : {}),
    };
    const ref = await db.collection("posts").add(data);
    return toPostView(ref.id, data, now);
}

/** Schedules an existing draft. Only a plain draft the owner could edit in the app; never a queued, publishing or Autopilot post. */
export async function scheduleDraftPost(
    uid: string,
    postId: string,
    scheduledFor: string,
    db: Firestore = getFirestore(),
    now = Date.now()
): Promise<PostView> {
    if (typeof postId !== "string" || !postId || postId.includes("/")) throw new PostServiceError("not_found", "I couldn't find that post.");
    const when = parseScheduleTime(scheduledFor, now);
    const ref = db.collection("posts").doc(postId);
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const data = snap.data() as Raw | undefined;
        // Same answer for "missing" and "someone else's" so ids can't be probed.
        if (!snap.exists || !data || data.user_id !== uid) throw new PostServiceError("not_found", "I couldn't find that post.");
        const status = normalizeStatus(data.status) || "DRAFT";
        if (data.source === "autopilot") throw new PostServiceError("not_editable", "This post came from Autopilot, so it is scheduled from the Autopilot review inbox.");
        if (status !== "DRAFT") throw new PostServiceError("not_editable", `Only a draft can be scheduled here. This post is ${status.toLowerCase().replace(/_/g, " ")}.`);
        if (!(typeof data.content === "string" && data.content.trim())) throw new PostServiceError("invalid", "The draft has no text yet.");
        const update = { status: "SCHEDULED", scheduledFor: Timestamp.fromDate(when), updatedAt: Timestamp.fromMillis(now) };
        tx.update(ref, update);
        return toPostView(postId, { ...data, ...update }, now);
    });
}

/** One of the caller's posts by id, or null (the same answer for "missing" and "someone else's"). */
export async function getPostView(uid: string, postId: string, db: Firestore = getFirestore(), now = Date.now()): Promise<PostView | null> {
    if (typeof postId !== "string" || !postId || postId.includes("/")) return null;
    const snap = await db.collection("posts").doc(postId).get();
    const data = snap.data() as Raw | undefined;
    if (!snap.exists || !data || data.user_id !== uid) return null;
    return toPostView(postId, data, now);
}

export interface EngagementSummary {
    published: number;
    publishedLast7Days: number;
    /** null = no published post reports it yet (unknown, not zero). */
    views: number | null;
    interactions: number | null;
}

const reported = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Totals over published posts. A metric nobody reports is null, never 0 (mirrors lib/posts/counts.ts). */
export function summarizeEngagement(posts: Raw[], now = Date.now()): EngagementSummary {
    const published = posts.filter((p) => normalizeStatus(p.status) === "PUBLISHED");
    const weekStart = now - 7 * 24 * 3600_000;
    const sum = (pick: (p: Raw) => unknown) => {
        const values = published.map(pick).filter(reported);
        return values.length ? values.reduce((a, b) => a + b, 0) : null;
    };
    const likes = sum((p) => p.likes);
    const comments = sum((p) => p.comments);
    const shares = sum((p) => p.shares);
    return {
        published: published.length,
        publishedLast7Days: published.filter((p) => {
            const at = toMs(p.publishedAt) ?? toMs(p.scheduledFor) ?? toMs(p.date) ?? toMs(p.createdAt);
            return at !== undefined && at >= weekStart && at <= now;
        }).length,
        views: sum((p) => p.views),
        interactions: likes === null && comments === null && shares === null ? null : (likes ?? 0) + (comments ?? 0) + (shares ?? 0),
    };
}

export async function getEngagementSummary(uid: string, db: Firestore = getFirestore(), now = Date.now()): Promise<EngagementSummary> {
    return summarizeEngagement((await loadAll(uid, db)).map((p) => p.data), now);
}
