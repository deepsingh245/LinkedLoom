import { FirebaseError } from "firebase/app";

// Callable error codes whose messages are written for users (limits, timeouts, bad keys).
const USER_FACING_CODES = new Set([
  "functions/resource-exhausted",
  "functions/deadline-exceeded",
  "functions/failed-precondition",
  "functions/invalid-argument",
  "functions/not-found",
]);

/** Prefer the backend's readable message for user-facing callable errors, else the fallback. */
export function callableErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof FirebaseError && USER_FACING_CODES.has(error.code) && error.message) {
    return error.message;
  }
  return fallback;
}

/** True when the backend stopped an AI call because the workspace has no credits left and no working default key. */
export function isOutOfCreditsError(error: unknown): boolean {
  if (!(error instanceof FirebaseError) || error.code !== "functions/resource-exhausted") return false;
  return (error as { details?: { kind?: string } }).details?.kind === "out_of_credits";
}

/** "1 January": when the free monthly credits refill (the 1st, UTC). Same wording as the backend's message. */
export function nextRefillLabel(now = new Date()): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return `1 ${next.toLocaleString("en-GB", { month: "long", timeZone: "UTC" })}`;
}
