import { describe, expect, it } from "vitest";
import { parseDayKey } from "@/lib/calendar/dates";
import { editorActions, momentFrom, scheduleProblem } from "./editor-rules";

describe("editorActions", () => {
    it("manual writing needs only post text (no AI fields)", () => {
        expect(editorActions({ content: "Hello LinkedIn", lockedByAutopilot: false, targetConnected: true }))
            .toEqual({ canSave: true, canSchedule: true, canPublish: true, blockedReason: null });
    });

    it("explains why nothing is possible without text", () => {
        const actions = editorActions({ content: "   ", lockedByAutopilot: false, targetConnected: true });
        expect(actions).toMatchObject({ canSave: false, canSchedule: false, canPublish: false });
        expect(actions.blockedReason).toMatch(/Add post text/);
    });

    it("publish now requires a connected account but saving and scheduling don't", () => {
        expect(editorActions({ content: "Hi", lockedByAutopilot: false, targetConnected: false }))
            .toMatchObject({ canSave: true, canSchedule: true, canPublish: false });
    });

    it("blocks schedule and publish over the LinkedIn limit but still allows saving", () => {
        const actions = editorActions({ content: "x".repeat(3001), lockedByAutopilot: false, targetConnected: true });
        expect(actions).toMatchObject({ canSave: true, canSchedule: false, canPublish: false });
        expect(actions.blockedReason).toMatch(/3,000/);
    });

    it("leaves rescheduling of approved Autopilot posts to the Autopilot inbox", () => {
        expect(editorActions({ content: "Hi", lockedByAutopilot: true, targetConnected: true }))
            .toMatchObject({ canSave: true, canSchedule: false, canPublish: false });
    });
});

describe("scheduling a day picked in the calendar", () => {
    const now = new Date(2026, 11, 16, 12, 0).getTime();

    it("keeps the calendar day and the chosen local time", () => {
        const moment = momentFrom(parseDayKey("2026-12-18")!, "09:30")!;
        expect([moment.getFullYear(), moment.getMonth(), moment.getDate(), moment.getHours(), moment.getMinutes()]).toEqual([2026, 11, 18, 9, 30]);
        expect(scheduleProblem(parseDayKey("2026-12-18")!, "09:30", now)).toBeNull();
    });

    it("rejects past, too-soon and malformed times", () => {
        expect(scheduleProblem(undefined, "09:00", now)).toBe("Pick a date.");
        expect(scheduleProblem(parseDayKey("2026-12-16")!, "", now)).toBe("Pick a time.");
        expect(scheduleProblem(parseDayKey("2026-12-16")!, "25:00", now)).toBe("Pick a time.");
        expect(scheduleProblem(parseDayKey("2026-12-16")!, "11:59", now)).toMatch(/passed/);
        expect(scheduleProblem(parseDayKey("2026-12-16")!, "12:01", now)).toMatch(/too close/);
        expect(scheduleProblem(parseDayKey("2026-12-16")!, "12:03", now)).toBeNull();
    });

    it("handles a late-evening slot on the last day of the month", () => {
        const moment = momentFrom(parseDayKey("2026-12-31")!, "23:45")!;
        expect(moment.getDate()).toBe(31);
        expect(moment.getHours()).toBe(23);
    });
});
