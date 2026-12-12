import { describe, expect, it } from "vitest";
import { atLocalTime, dayKey, parseDayKey } from "./dates";

// Run under several zones too: `npm run test:tz` (UTC-8, UTC+5:30, UTC+13).
describe("day keys", () => {
    it("round-trips a local day", () => {
        const day = parseDayKey("2026-12-18")!;
        expect(day.getFullYear()).toBe(2026);
        expect(day.getMonth()).toBe(11);
        expect(day.getDate()).toBe(18);
        expect(day.getHours()).toBe(0);
        expect(dayKey(day)).toBe("2026-12-18");
    });

    it("keeps late-evening and just-after-midnight times on their own local day", () => {
        expect(dayKey(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
        expect(dayKey(new Date(2027, 0, 1, 0, 1))).toBe("2027-01-01");
    });

    it("rejects malformed and impossible dates", () => {
        expect(parseDayKey("2026-02-31")).toBeNull();
        expect(parseDayKey("2026-13-01")).toBeNull();
        expect(parseDayKey("18-12-2026")).toBeNull();
        expect(parseDayKey("")).toBeNull();
        expect(parseDayKey(null)).toBeNull();
    });

    it("combines a calendar day with a chosen time without shifting the day", () => {
        const moment = atLocalTime(parseDayKey("2026-03-29")!, 23, 30);
        expect(dayKey(moment)).toBe("2026-03-29");
        expect(moment.getHours()).toBe(23);
        expect(moment.getMinutes()).toBe(30);
    });
});
