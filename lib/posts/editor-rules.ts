import { atLocalTime } from "@/lib/calendar/dates";

export const LINKEDIN_MAX_LENGTH = 3000;
/** Same lead time the scheduler needs; anything sooner should use Publish now. */
export const MIN_LEAD_MS = 2 * 60_000;

/** "HH:mm" on a local calendar day → that moment, or null for an unreadable time. */
export function momentFrom(day: Date | undefined, time: string): Date | null {
    if (!day) return null;
    const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
    if (!match) return null;
    const [hours, minutes] = [Number(match[1]), Number(match[2])];
    if (hours > 23 || minutes > 59) return null;
    return atLocalTime(day, hours, minutes);
}

/** Why a picked date and time can't be scheduled, or null when it can. */
export function scheduleProblem(day: Date | undefined, time: string, now = Date.now()): string | null {
    if (!day) return "Pick a date.";
    const moment = momentFrom(day, time);
    if (!moment) return "Pick a time.";
    if (moment.getTime() < now + MIN_LEAD_MS) return "That time has passed or is too close. Pick a time at least 2 minutes from now, or use Publish now.";
    return null;
}

export interface EditorActionInput {
    content: string;
    /** An approved Autopilot post that is queued or missed: rescheduling belongs to the Autopilot inbox. */
    lockedByAutopilot: boolean;
    /** The target network (LinkedIn, or Reddit) is connected. */
    targetConnected: boolean;
}

export interface EditorActions {
    canSave: boolean;
    canSchedule: boolean;
    /** Publish now needs a connected account; scheduling only warns, because the account can be connected before the time. */
    canPublish: boolean;
    /** Shown next to the actions when something is unavailable. */
    blockedReason: string | null;
}

export function editorActions({ content, lockedByAutopilot, targetConnected }: EditorActionInput): EditorActions {
    const hasText = content.trim().length > 0;
    const overLimit = content.length > LINKEDIN_MAX_LENGTH;
    const blockedReason = !hasText ? "Add post text to save, schedule or publish."
        : lockedByAutopilot ? "This Autopilot post is rescheduled from the Autopilot inbox. You can still edit and save its text."
            : overLimit ? `Shorten the post to ${LINKEDIN_MAX_LENGTH.toLocaleString("en-US")} characters to schedule or publish it.`
                : null;
    const canSchedule = hasText && !overLimit && !lockedByAutopilot;
    return { canSave: hasText, canSchedule, canPublish: canSchedule && targetConnected, blockedReason };
}
