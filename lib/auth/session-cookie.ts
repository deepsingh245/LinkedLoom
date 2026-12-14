import { SESSION_COOKIE } from "./route-guard";

/**
 * The "signed in" hint cookie read by proxy.ts. It holds no token or user data (just "1"), so it is safe
 * to set from the browser; it only decides which page to show first.
 */
const TWO_WEEKS = 14 * 24 * 60 * 60;

export function setSessionCookie() {
    if (typeof document === "undefined") return;
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${SESSION_COOKIE}=1; Path=/; Max-Age=${TWO_WEEKS}; SameSite=Lax${secure}`;
}

export function clearSessionCookie() {
    if (typeof document === "undefined") return;
    document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function syncSessionCookie(signedIn: boolean) {
    if (signedIn) setSessionCookie();
    else clearSessionCookie();
}
