/**
 * Calendar days are passed between screens as `yyyy-mm-dd` in the viewer's local time zone
 * (e.g. /calendar?date=2026-12-18, /create?date=2026-12-18). Never parse these with `new Date("yyyy-mm-dd")`:
 * that is read as UTC midnight and lands on the previous day west of Greenwich.
 */

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (value: number) => String(value).padStart(2, "0");

/** Local calendar day of a moment, as yyyy-mm-dd. */
export function dayKey(value: Date | number): string {
    const date = new Date(value);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** yyyy-mm-dd → local midnight of that day, or null when the text isn't a real date. */
export function parseDayKey(key: string | null | undefined): Date | null {
    const match = key ? DAY_KEY.exec(key) : null;
    if (!match) return null;
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const date = new Date(year, month - 1, day);
    // Reject overflow such as 2026-02-31 (which JS would roll into March).
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

/** The viewer's IANA time zone, e.g. "Europe/Berlin". Scheduling and calendar days use it. */
export function viewerTimeZone(): string {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || "your local time";
    } catch {
        return "your local time";
    }
}

/** A day plus hh:mm in local time → that moment. */
export function atLocalTime(day: Date, hour: number, minute: number): Date {
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
}
