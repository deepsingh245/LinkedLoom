import { describe, expect, it } from "vitest";
import { bucketOf, countBuckets, excerptOf, needsAttentionCount, nextStep, personaAutomation, realPendingCount } from "./review";

const item = (over: Partial<{ approvalStatus: "pending" | "approved" | "rejected"; state: string; demo: boolean }> = {}) => ({
    approvalStatus: "pending" as const,
    state: "PENDING_APPROVAL",
    demo: false,
    ...over,
});

describe("inbox buckets", () => {
    it("keeps voice samples out of drafts to review", () => {
        const items = [item(), item(), item({ demo: true }), item({ demo: true })];
        expect(realPendingCount(items)).toBe(2);
        expect(countBuckets(items)).toMatchObject({ pending: 2, samples: 2 });
    });

    it("sample-only inbox has nothing to review", () => {
        expect(realPendingCount([item({ demo: true })])).toBe(0);
    });

    it("maps approved drafts by publish state and rejected samples to rejected", () => {
        expect(bucketOf(item({ approvalStatus: "approved", state: "SCHEDULED" }))).toBe("scheduled");
        expect(bucketOf(item({ approvalStatus: "approved", state: "MISSED" }))).toBe("scheduled");
        expect(bucketOf(item({ approvalStatus: "approved", state: "PUBLISHED" }))).toBe("published");
        expect(bucketOf(item({ approvalStatus: "rejected", demo: true }))).toBe("rejected");
    });

    it("counts approved drafts that need the user", () => {
        expect(needsAttentionCount([{ state: "FAILED" }, { state: "MISSED" }, { state: "RECONCILIATION_REQUIRED" }, { state: "SCHEDULED" }])).toBe(3);
    });
});

describe("excerptOf", () => {
    it("uses the first non-empty line and truncates", () => {
        expect(excerptOf({ topic: "t", variants: { linkedin: { text: "\n\nHello world\nsecond", status: "" } } })).toBe("Hello world");
        expect(excerptOf({ topic: "t", variants: { linkedin: { text: "x".repeat(200), status: "" } } }, 10)).toBe(`${"x".repeat(9)}…`);
        expect(excerptOf({ topic: "Fallback topic", variants: { linkedin: { text: "", status: "" } } })).toBe("Fallback topic");
    });
});

describe("nextStep", () => {
    const active = { id: "a", status: "active" as const };
    const paused = { id: "p", status: "paused" as const };
    const archived = { id: "x", status: "archived" as const };

    it("leads with setup when no live persona exists", () => {
        expect(nextStep({ personas: [], autopilotEnabled: true, realPending: 0 })).toEqual({ kind: "setup" });
        expect(nextStep({ personas: [archived], autopilotEnabled: true, realPending: 3 })).toEqual({ kind: "setup" });
    });

    it("prefers waiting drafts, even when stopped", () => {
        expect(nextStep({ personas: [active], autopilotEnabled: false, realPending: 2 })).toEqual({ kind: "review", count: 2 });
    });

    it("explains stopped and all-paused states", () => {
        expect(nextStep({ personas: [active], autopilotEnabled: false, realPending: 0 })).toEqual({ kind: "stopped" });
        expect(nextStep({ personas: [paused], autopilotEnabled: true, realPending: 0 })).toEqual({ kind: "all-paused" });
    });

    it("offers research for active personas only", () => {
        expect(nextStep({ personas: [active, paused], autopilotEnabled: true, realPending: 0 })).toEqual({ kind: "research", personaIds: ["a"] });
    });
});

describe("personaAutomation", () => {
    const base = { status: "active" as const, research: { autoRun: false }, publishing: { approvalMode: "manual" as const } };

    it("describes on-demand research with approval", () => {
        expect(personaAutomation(base, true)).toEqual({ research: "Research starts when you ask", approval: "Approval required" });
    });

    it("describes scheduled research and auto-publish", () => {
        const next = new Date("2026-12-15T08:30:00Z");
        expect(personaAutomation({ ...base, research: { autoRun: true }, nextRunAt: next, publishing: { approvalMode: "automatic" } }, true, () => "Tue 08:30"))
            .toEqual({ research: "Researches on schedule · next Tue 08:30", approval: "Auto-publish on" });
    });

    it("shows paused and stopped states before the schedule", () => {
        expect(personaAutomation({ ...base, status: "paused", research: { autoRun: true } }, true).research).toBe("Paused · no research");
        expect(personaAutomation({ ...base, research: { autoRun: true } }, false).research).toBe("Autopilot stopped · no research");
    });
});
