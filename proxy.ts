import { NextResponse, type NextRequest } from "next/server";
import { decide, SESSION_COOKIE } from "@/lib/auth/route-guard";

/**
 * Next 16 "proxy" (formerly middleware): send signed-out visitors of app pages to login, and signed-in users
 * away from login/register. Based on a hint cookie only (see lib/auth/route-guard.ts); the real checks are
 * the client guard, Firestore rules and Cloud Functions.
 */
export function proxy(request: NextRequest) {
    const signedIn = request.cookies.get(SESSION_COOKIE)?.value === "1";
    const decision = decide(request.nextUrl.pathname, request.nextUrl.search, signedIn);
    if (decision.action === "redirect") return NextResponse.redirect(new URL(decision.to, request.url));
    return NextResponse.next();
}

export const config = {
    // Only pages that can redirect; never assets, API routes or Next internals.
    matcher: [
        "/dashboard/:path*", "/create/:path*", "/schedule/:path*", "/calendar/:path*", "/analytics/:path*",
        "/autopilot/:path*", "/settings/:path*", "/integrations/:path*", "/admin/:path*",
        "/login", "/register", "/forgot-password",
    ],
};
