/**
 * Public promises, shared by the homepage, sign-up and auth pages so they always say the same thing.
 * Keep them true to what the product does today (verified in code):
 * - No billing exists yet, so starting costs nothing and needs no payment details.
 * - Autopilot is behind NEXT_PUBLIC_AUTOPILOT_ENABLED (build-time): when on, every new account gets it in early access.
 * - Autopilot drafts wait for approval by default; auto-publish is a per-persona opt-in with confirmation.
 * - Stop all halts research and approvals; posts already scheduled still publish unless unscheduled.
 */

export const AUTOPILOT_AVAILABLE = process.env.NEXT_PUBLIC_AUTOPILOT_ENABLED === "true";

/** What "Start free" gives you today. */
export const START_FREE_PROMISE = AUTOPILOT_AVAILABLE
    ? "Free to start, no payment details. Write, preview, and schedule posts for LinkedIn, X, and Reddit with Autopilot in early access."
    : "Free to start, no payment details. Write, preview, and schedule posts for LinkedIn, X, and Reddit. Autopilot is in early access and not open to new accounts yet.";

/** Short label for badges, e.g. "Early access". */
export const AUTOPILOT_ACCESS_LABEL = AUTOPILOT_AVAILABLE ? "Early access, included" : "Early access, coming soon";

export const APPROVAL_PROMISE = "You approve every Autopilot draft by default. Auto-publish is off unless you turn it on for a persona and confirm.";

export const STOP_ALL_PROMISE = "Stop all halts research and approvals for every persona at once. Posts you've already scheduled stay queued until you unschedule them.";
