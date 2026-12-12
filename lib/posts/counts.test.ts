import { describe, expect, it } from "vitest";
import type { Post } from "@/types";
import { dailyActivity, engagementTotals, postBucket, postEngagement, publishedInLast, relevantDate, summarizePosts } from "./counts";

// Wed 16 Dec 2026, 12:00 local time.
const NOW = new Date(2026, 11, 16, 12, 0, 0).getTime();
const at = (day: number, hour = 9) => new Date(2026, 11, day, hour, 0, 0);
const post = (over: Partial<Post>): Post => ({ id: Math.random().toString(36).slice(2), content: "x", status: "DRAFT", ...over });

describe("postBucket", () => {
    it("puts every status in exactly one bucket", () => {
        expect(postBucket(post({ status: "draft" }), NOW)).toBe("drafts");
        expect(postBucket(post({ status: "weird-legacy" }), NOW)).toBe("drafts");
        expect(postBucket(post({ status: "SCHEDULED", scheduledFor: at(17) }), NOW)).toBe("scheduled");
        expect(postBucket(post({ status: "PUBLISHING", scheduledFor: at(16, 11) }), NOW)).toBe("scheduled");
        expect(postBucket(post({ status: "published" }), NOW)).toBe("published");
        for (const status of ["FAILED", "MISSED", "PARTIAL", "RECONCILIATION_REQUIRED", "RETRY_PENDING"]) {
            expect(postBucket(post({ status, scheduledFor: at(17) }), NOW)).toBe("attention");
        }
    });

    it("treats an overdue queued post as needing attention", () => {
        expect(postBucket(post({ status: "SCHEDULED", scheduledFor: at(16, 10) }), NOW)).toBe("attention");
    });
});

describe("summarizePosts", () => {
    const posts = [
        post({ status: "DRAFT", createdAt: at(15) }),
        post({ status: "DRAFT", createdAt: at(1) }),
        post({ status: "SCHEDULED", scheduledFor: at(18), createdAt: at(15) }),
        post({ status: "SCHEDULED", scheduledFor: at(17), createdAt: at(14) }),
        post({ status: "PUBLISHED", publishedAt: at(15), createdAt: at(2) }),
        post({ status: "PUBLISHED", publishedAt: at(1), createdAt: at(15) }),
        post({ status: "FAILED", scheduledFor: at(14), createdAt: at(14) }),
    ];

    it("counts add up to the total", () => {
        const summary = summarizePosts(posts, NOW);
        expect(summary.drafts + summary.scheduled + summary.published + summary.attention).toBe(summary.total);
        expect(summary).toMatchObject({ total: 7, drafts: 2, scheduled: 2, published: 2, attention: 1 });
    });

    it("counts posts published this week by when they went out, not when they were created", () => {
        // Old post published this week counts; a post created this week but published long ago doesn't.
        expect(summarizePosts(posts, NOW).publishedThisWeek).toBe(1);
    });

    it("uses the last 7 local calendar days including today", () => {
        const edge = [post({ status: "PUBLISHED", publishedAt: new Date(2026, 11, 10, 0, 5) }), post({ status: "PUBLISHED", publishedAt: new Date(2026, 11, 9, 23, 55) })];
        expect(summarizePosts(edge, NOW).publishedThisWeek).toBe(1);
    });

    it("lists upcoming posts soonest first", () => {
        expect(summarizePosts(posts, NOW).upcoming.map((p) => (p.scheduledFor as Date).getDate())).toEqual([17, 18]);
    });
});

describe("relevantDate", () => {
    it("shows the date that matters for each state", () => {
        expect(relevantDate(post({ status: "SCHEDULED", scheduledFor: at(18), createdAt: at(1) }))).toMatchObject({ label: "Scheduled for", ms: at(18).getTime(), withTime: true });
        expect(relevantDate(post({ status: "FAILED", scheduledFor: at(14), createdAt: at(1) }))).toMatchObject({ label: "Was due", ms: at(14).getTime() });
        expect(relevantDate(post({ status: "PUBLISHED", publishedAt: at(15), createdAt: at(1) }))).toMatchObject({ label: "Published", ms: at(15).getTime(), withTime: false });
        expect(relevantDate(post({ status: "DRAFT", createdAt: at(3) }))).toMatchObject({ label: "Created", ms: at(3).getTime() });
    });
});

describe("engagementTotals", () => {
    it("reports unknown instead of zero when no post carries metrics", () => {
        expect(engagementTotals([post({ status: "PUBLISHED" })])).toEqual({ views: null, interactions: null, likes: null, rate: null });
    });

    it("sums reported metrics of published posts only", () => {
        const totals = engagementTotals([
            post({ status: "PUBLISHED", views: 100, likes: 4, comments: 1 }),
            post({ status: "PUBLISHED", views: 0, likes: 0 }),
            post({ status: "DRAFT", views: 999, likes: 999 }),
        ]);
        expect(totals).toEqual({ views: 100, interactions: 5, likes: 4, rate: 5 });
    });
});

describe("analytics period helpers", () => {
    it("selects posts published in the period by publish day", () => {
        const posts = [
            post({ status: "PUBLISHED", publishedAt: at(16, 8) }),
            post({ status: "PUBLISHED", publishedAt: at(10, 0) }),
            post({ status: "PUBLISHED", publishedAt: new Date(2026, 11, 9, 23, 59) }),
            post({ status: "SCHEDULED", scheduledFor: at(16, 8) }),
        ];
        expect(publishedInLast(posts, 7, NOW)).toHaveLength(2);
        expect(publishedInLast(posts, 30, NOW)).toHaveLength(3);
    });

    it("keeps unreported metrics distinct from zero", () => {
        expect(postEngagement({})).toEqual({ views: null, likes: null, comments: null, shares: null, interactions: null });
        expect(postEngagement({ views: 0, likes: 0 })).toEqual({ views: 0, likes: 0, comments: null, shares: null, interactions: 0 });
        expect(postEngagement({ likes: 3, comments: 2, shares: 1 }).interactions).toBe(6);
    });

    it("labels long periods with dates", () => {
        const days = dailyActivity([], 30, NOW);
        expect(days).toHaveLength(30);
        expect(days[29].label).toBe("Dec 16");
    });
});

describe("dailyActivity", () => {
    it("returns 7 dated days ending today and buckets by publish day", () => {
        const days = dailyActivity([post({ status: "PUBLISHED", publishedAt: at(15, 8), likes: 3, comments: 2 })], 7, NOW);
        expect(days).toHaveLength(7);
        expect(days[0].key).toBe("2026-12-10");
        expect(days[6].key).toBe("2026-12-16");
        expect(days[5]).toMatchObject({ key: "2026-12-15", posts: 1, interactions: 5 });
        expect(days[5].label).toBe("Tue 15");
    });
});
