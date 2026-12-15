import { describe, expect, it } from "vitest";
import { Timestamp } from "firebase-admin/firestore";
import {
    cleanPostContent, countPosts, createDraftPost, getPostCounts, listUserPosts, parseScheduleTime, postBucket, PostServiceError, scheduleDraftPost,
} from "../src/posts/service";
import {
    cancelPendingAction, claimPendingAction, finishPendingAction, isValidSessionId, loadSession, MAX_SESSION_MESSAGES, newPendingAction, PENDING_TTL_MS, publicPending, saveSession, SESSION_TTL_MS,
} from "../src/ask-linkedloom/sessions";
import { createFakeFirestore } from "./helpers/fake-firestore";

const NOW = Date.parse("2026-06-10T10:00:00Z");
const inHours = (h: number) => new Date(NOW + h * 3600_000).toISOString();
const ts = (ms: number) => Timestamp.fromMillis(ms);

describe("post buckets and counts", () => {
    it("puts each post in exactly one bucket (mirrors the app's tab counts)", () => {
        const posts = [
            { status: "DRAFT" },
            { status: "draft" },
            { status: "weird-legacy" },
            { status: "SCHEDULED", scheduledFor: ts(NOW + 3600_000) },
            { status: "PUBLISHING" },
            { status: "PUBLISHED" },
            { status: "FAILED" },
            { status: "RETRY_PENDING" },
            { status: "SCHEDULED", scheduledFor: ts(NOW - 2 * 3600_000) }, // overdue → attention
        ];
        expect(countPosts(posts, NOW)).toEqual({ total: 9, drafts: 3, scheduled: 2, published: 1, attention: 3 });
        expect(postBucket({ status: "SCHEDULED", scheduledFor: ts(NOW - 10 * 60_000) }, NOW)).toBe("scheduled");
    });
});

describe("parseScheduleTime / cleanPostContent", () => {
    it("requires an offset, a future time and at most a year ahead", () => {
        expect(parseScheduleTime(inHours(2), NOW).toISOString()).toBe(inHours(2));
        expect(parseScheduleTime("2026-06-11T09:30:00+05:30", NOW).toISOString()).toBe("2026-06-11T04:00:00.000Z");
        for (const bad of ["2026-06-11T09:30:00", "tomorrow", "2026-06-11", inHours(-1), new Date(NOW + 30_000).toISOString(), new Date(NOW + 400 * 86400_000).toISOString()]) {
            expect(() => parseScheduleTime(bad, NOW)).toThrow(PostServiceError);
        }
    });

    it("trims text and enforces the LinkedIn limit", () => {
        expect(cleanPostContent("  hello\r\nworld  ")).toBe("hello\nworld");
        expect(() => cleanPostContent("   ")).toThrow(/empty/);
        expect(() => cleanPostContent("a".repeat(3001))).toThrow(/3000/);
    });
});

describe("post service", () => {
    it("creates a draft in the editor's shape with no server-owned fields", async () => {
        const { db, store } = createFakeFirestore();
        const view = await createDraftPost("u1", { content: " My post " }, db, NOW);
        const saved = [...store.entries()].find(([k]) => k.startsWith("posts/"))![1];
        expect(saved).toMatchObject({ content: "My post", status: "DRAFT", user_id: "u1", platforms: ["linkedin"], linkedinUrn: "", mediaUrls: [], imageUrl: null });
        for (const forbidden of ["results", "publishLease", "attempts", "publishedAt", "nextAttemptAt", "publishedUrl", "source", "contentItemId", "personaId", "workspaceId", "approvedBy"]) {
            expect(saved).not.toHaveProperty(forbidden);
        }
        expect(saved).not.toHaveProperty("scheduledFor");
        expect(view).toMatchObject({ status: "DRAFT", bucket: "drafts", fromAutopilot: false });
    });

    it("creates a scheduled post only with a valid future time", async () => {
        const { db, store } = createFakeFirestore();
        const view = await createDraftPost("u1", { content: "Later", scheduledFor: inHours(3) }, db, NOW);
        expect(view).toMatchObject({ status: "SCHEDULED", bucket: "scheduled", scheduledFor: inHours(3) });
        expect([...store.values()][0].status).toBe("SCHEDULED");
        await expect(createDraftPost("u1", { content: "Past", scheduledFor: inHours(-2) }, db, NOW)).rejects.toThrow(PostServiceError);
        expect(store.size).toBe(1);
    });

    it("schedules a plain draft, and nothing else", async () => {
        const { db, store, seed } = createFakeFirestore();
        seed("posts/d1", { user_id: "u1", status: "DRAFT", content: "Hi" });
        seed("posts/d2", { user_id: "u1", status: "draft", content: "Legacy draft" });
        seed("posts/other", { user_id: "u2", status: "DRAFT", content: "Not yours" });
        seed("posts/pub", { user_id: "u1", status: "PUBLISHED", content: "Out" });
        seed("posts/sched", { user_id: "u1", status: "SCHEDULED", content: "Queued" });
        seed("posts/busy", { user_id: "u1", status: "PUBLISHING", content: "Going" });
        seed("posts/auto", { user_id: "u1", status: "DRAFT", source: "autopilot", content: "Autopilot" });
        seed("posts/empty", { user_id: "u1", status: "DRAFT", content: " " });

        const ok = await scheduleDraftPost("u1", "d1", inHours(5), db, NOW);
        expect(ok).toMatchObject({ status: "SCHEDULED", scheduledFor: inHours(5) });
        expect(store.get("posts/d1")).toMatchObject({ status: "SCHEDULED", user_id: "u1", content: "Hi" });
        await scheduleDraftPost("u1", "d2", inHours(5), db, NOW);

        const code = async (id: string, uid = "u1") => scheduleDraftPost(uid, id, inHours(5), db, NOW).catch((e: PostServiceError) => e.code);
        expect(await code("other")).toBe("not_found");
        expect(await code("missing")).toBe("not_found");
        expect(await code("d1", "u2")).toBe("not_found");
        expect(await code("pub")).toBe("not_editable");
        expect(await code("sched")).toBe("not_editable");
        expect(await code("busy")).toBe("not_editable");
        expect(await code("auto")).toBe("not_editable");
        expect(await code("empty")).toBe("invalid");
        expect(store.get("posts/pub")!.status).toBe("PUBLISHED");
        expect(store.get("posts/other")!.status).toBe("DRAFT");
    });

    it("lists only the caller's posts, filtered and capped, with short previews", async () => {
        const { db, seed } = createFakeFirestore();
        seed("posts/a", { user_id: "u1", status: "DRAFT", content: "x".repeat(500), createdAt: ts(NOW - 1000) });
        seed("posts/b", { user_id: "u1", status: "SCHEDULED", content: "b", scheduledFor: ts(NOW + 7200_000), createdAt: ts(NOW - 500) });
        seed("posts/c", { user_id: "u1", status: "SCHEDULED", content: "c", scheduledFor: ts(NOW + 3600_000), createdAt: ts(NOW - 2000) });
        seed("posts/z", { user_id: "u2", status: "DRAFT", content: "secret", createdAt: ts(NOW) });
        const all = await listUserPosts("u1", {}, db, NOW);
        expect(all.map((p) => p.id)).toEqual(["b", "a", "c"]);
        expect(all.find((p) => p.id === "a")!.preview.length).toBeLessThanOrEqual(241);
        expect(JSON.stringify(all)).not.toContain("secret");
        expect((await listUserPosts("u1", { bucket: "scheduled" }, db, NOW)).map((p) => p.id)).toEqual(["c", "b"]); // soonest first
        expect(await listUserPosts("u1", { limit: 1 }, db, NOW)).toHaveLength(1);
        expect(await getPostCounts("u1", db, NOW)).toEqual({ total: 3, drafts: 1, scheduled: 2, published: 0, attention: 0, truncated: false });
    });
});

describe("Ask sessions", () => {
    const pendingInput = { tool: "publishNow", args: { postId: "p1" }, title: "Publish now", consequence: "Posts to LinkedIn immediately." };

    it("validates ids and starts fresh for unknown, foreign or expired sessions", async () => {
        const { db, seed } = createFakeFirestore();
        expect(isValidSessionId("abcdefgh1234")).toBe(true);
        expect(isValidSessionId("a/b")).toBe(false);
        expect(isValidSessionId("short")).toBe(false);
        const fresh = await loadSession("u1", "u1", "../../etc", db, NOW);
        expect(fresh.messages).toEqual([]);
        expect(isValidSessionId(fresh.id)).toBe(true);

        seed("workspaces/u1/askSessions/foreign-session-1", { uid: "u2", messages: [{ role: "user", text: "private", at: 1 }], expiresAt: ts(NOW + 1000) });
        const foreign = await loadSession("u1", "u1", "foreign-session-1", db, NOW);
        expect(foreign.id).not.toBe("foreign-session-1");
        expect(foreign.messages).toEqual([]);

        seed("workspaces/u1/askSessions/expired-session-1", { uid: "u1", messages: [{ role: "user", text: "old", at: 1 }], expiresAt: ts(NOW - 1) });
        expect((await loadSession("u1", "u1", "expired-session-1", db, NOW)).messages).toEqual([]);
    });

    it("saves capped history with a 24 hour expiry and reloads it", async () => {
        const { db, store } = createFakeFirestore();
        const messages = Array.from({ length: 30 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", text: `m${i}`, at: i }));
        await saveSession("u1", "u1", { id: "session-abc-1", messages }, db, NOW);
        const stored = store.get("workspaces/u1/askSessions/session-abc-1") as { expiresAt: Timestamp; messages: unknown[]; uid: string };
        expect(stored.messages).toHaveLength(MAX_SESSION_MESSAGES);
        expect(stored.expiresAt.toMillis()).toBe(NOW + SESSION_TTL_MS);
        expect(stored.uid).toBe("u1");
        const loaded = await loadSession("u1", "u1", "session-abc-1", db, NOW + 1000);
        expect(loaded.id).toBe("session-abc-1");
        expect(loaded.messages.at(-1)!.text).toBe("m29");
    });

    it("never exposes the arguments of a waiting action to the browser", () => {
        const pending = newPendingAction(pendingInput, NOW);
        const view = publicPending(pending);
        expect(Object.keys(view).sort()).toEqual(["consequence", "expiresAt", "id", "title"]);
        expect(pending.expiresAt).toBe(NOW + PENDING_TTL_MS);
    });

    it("lets a confirmation be claimed exactly once, only by its owner, only before it expires", async () => {
        const { db } = createFakeFirestore();
        const pending = newPendingAction(pendingInput, NOW);
        await saveSession("u1", "u1", { id: "session-abc-1", messages: [], pendingAction: pending }, db, NOW);

        await expect(claimPendingAction("u1", "u2", "session-abc-1", pending.id, db, NOW)).rejects.toMatchObject({ code: "not-found" });
        await expect(claimPendingAction("u1", "u1", "session-abc-1", "other-id", db, NOW)).rejects.toMatchObject({ code: "not-found" });
        await expect(claimPendingAction("u1", "u1", "nope-nope-1", pending.id, db, NOW)).rejects.toMatchObject({ code: "not-found" });

        const claimed = await claimPendingAction("u1", "u1", "session-abc-1", pending.id, db, NOW + 1000);
        expect(claimed).toMatchObject({ tool: "publishNow", args: { postId: "p1" }, status: "executing" });
        await expect(claimPendingAction("u1", "u1", "session-abc-1", pending.id, db, NOW + 2000)).rejects.toMatchObject({ code: "failed-precondition" });

        await finishPendingAction("u1", "session-abc-1", "done", { role: "assistant", text: "Published.", at: NOW }, db, NOW);
        const reloaded = await loadSession("u1", "u1", "session-abc-1", db, NOW + 3000);
        expect(reloaded.pendingAction).toBeUndefined();
        expect(reloaded.messages.at(-1)!.text).toBe("Published.");
        await expect(claimPendingAction("u1", "u1", "session-abc-1", pending.id, db, NOW + 4000)).rejects.toMatchObject({ code: "failed-precondition" });
    });

    it("refuses an expired confirmation and stops offering it", async () => {
        const { db } = createFakeFirestore();
        const pending = newPendingAction(pendingInput, NOW);
        await saveSession("u1", "u1", { id: "session-abc-1", messages: [], pendingAction: pending }, db, NOW);
        await expect(claimPendingAction("u1", "u1", "session-abc-1", pending.id, db, NOW + PENDING_TTL_MS + 1)).rejects.toMatchObject({ code: "failed-precondition" });
        expect((await loadSession("u1", "u1", "session-abc-1", db, NOW + PENDING_TTL_MS + 1)).pendingAction).toBeUndefined();
    });

    it("cancels once and then can no longer be confirmed", async () => {
        const { db } = createFakeFirestore();
        const pending = newPendingAction(pendingInput, NOW);
        await saveSession("u1", "u1", { id: "session-abc-1", messages: [], pendingAction: pending }, db, NOW);
        expect(await cancelPendingAction("u1", "u2", "session-abc-1", pending.id, db, NOW)).toBe(false);
        expect(await cancelPendingAction("u1", "u1", "session-abc-1", pending.id, db, NOW)).toBe(true);
        expect(await cancelPendingAction("u1", "u1", "session-abc-1", pending.id, db, NOW)).toBe(false);
        await expect(claimPendingAction("u1", "u1", "session-abc-1", pending.id, db, NOW)).rejects.toMatchObject({ code: "failed-precondition" });
    });
});
