"use client"

import { useEffect } from "react"
import { onIdTokenChanged } from "firebase/auth"
import { auth } from "@/lib/firebase"
import { syncSessionCookie } from "@/lib/auth/session-cookie"

/**
 * Keeps the edge "signed in" hint cookie (lib/auth/route-guard.ts) in step with Firebase Auth on every page,
 * whatever way the user signs in or out (email, Google, LinkedIn, sign-out, expired session). Renders nothing.
 */
export function SessionCookieSync() {
    useEffect(() => onIdTokenChanged(auth, (user) => syncSessionCookie(!!user)), [])
    return null
}
