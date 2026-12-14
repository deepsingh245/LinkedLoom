/**
 * Edge redirects (proxy.ts). Firebase Auth lives in the browser, so the edge only sees a hint cookie
 * (SESSION_COOKIE = "1" while signed in, kept in sync by SessionCookieSync). This is for a smoother UX only:
 * real protection stays in the client guard (AuthProvider), Firestore rules and the Cloud Functions.
 */

export const SESSION_COOKIE = "ll_session";

/** Areas that need a signed-in user. */
export const PROTECTED_PREFIXES = ["/dashboard", "/create", "/schedule", "/calendar", "/analytics", "/autopilot", "/settings", "/integrations", "/admin"];

/** Pages a signed-in user has no reason to see. */
export const SIGNED_OUT_ONLY = ["/login", "/register", "/forgot-password"];

const matches = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

export type GuardDecision = { action: "next" } | { action: "redirect"; to: string };

/** Only same-site relative paths are allowed as a post-login destination (no open redirects). */
export function safeNext(value: string | null | undefined): string | null {
    if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
    if (SIGNED_OUT_ONLY.some((p) => matches(value.split(/[?#]/)[0], p))) return null;
    return value;
}

export function decide(pathname: string, search: string, signedIn: boolean): GuardDecision {
    if (!signedIn && PROTECTED_PREFIXES.some((p) => matches(pathname, p))) {
        return { action: "redirect", to: `/login?next=${encodeURIComponent(pathname + search)}` };
    }
    if (signedIn && SIGNED_OUT_ONLY.some((p) => matches(pathname, p))) {
        const next = safeNext(new URLSearchParams(search).get("next"));
        return { action: "redirect", to: next ?? "/dashboard" };
    }
    return { action: "next" };
}
