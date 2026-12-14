/**
 * Firebase Auth error codes → messages people can act on. Never shows raw "Firebase: Error (auth/…)" text.
 * Credentials are never part of these errors; still, log only the code (see authErrorCode).
 */

const MESSAGES: Record<string, string> = {
    "auth/network-request-failed": "We couldn't connect to sign you in. Check your connection and try again in a moment.",
    "auth/invalid-credential": "That email and password don't match. Check them and try again.",
    "auth/invalid-login-credentials": "That email and password don't match. Check them and try again.",
    "auth/wrong-password": "That email and password don't match. Check them and try again.",
    "auth/user-not-found": "That email and password don't match. Check them and try again.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/user-disabled": "This account has been disabled. Contact support if you think this is a mistake.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes, then try again.",
    "auth/email-already-in-use": "An account with this email already exists. Sign in instead.",
    "auth/weak-password": "Choose a stronger password (at least 6 characters).",
    "auth/operation-not-allowed": "This sign-in method isn't available right now.",
    "auth/popup-closed-by-user": "The sign-in window was closed before you finished. Try again when you're ready.",
    "auth/cancelled-popup-request": "The sign-in window was closed before you finished. Try again when you're ready.",
    "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups for this site and try again.",
    "auth/account-exists-with-different-credential": "This email is already linked to another sign-in method. Use that method to sign in.",
    "auth/internal-error": "Something went wrong on our side. Try again in a moment.",
};

/** The Firebase error code, if the error has one (e.g. "auth/network-request-failed"). */
export function authErrorCode(error: unknown): string | undefined {
    const code = (error as { code?: unknown } | null)?.code;
    return typeof code === "string" ? code : undefined;
}

/** A friendly message for any sign-in / sign-up failure. */
export function authErrorMessage(error: unknown, fallback = "We couldn't sign you in. Try again in a moment."): string {
    const code = authErrorCode(error);
    if (code && MESSAGES[code]) return MESSAGES[code];
    // Some network failures surface without an auth code (e.g. a fetch TypeError).
    if (error instanceof TypeError && /fetch|network/i.test(error.message)) return MESSAGES["auth/network-request-failed"];
    return fallback;
}

/** Errors the user caused by closing a popup aren't worth an alarm; callers can stay quiet for these. */
export const isDismissal = (error: unknown) => ["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(authErrorCode(error) ?? "");
