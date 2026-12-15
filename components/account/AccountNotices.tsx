"use client"

import * as React from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { Coins, Linkedin, MailCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/components/providers/auth-provider"
import { api } from "@/lib/api"
import { daysUntil, getLinkedInConnectionStatus } from "@/lib/firebase/account"
import { nextRefillLabel } from "@/lib/firebase/errors"
import { useAiBlocked } from "@/lib/query/hooks/use-ai-billing"
import { queryKeys } from "@/lib/query/query-keys"
import { Routes } from "@/lib/routes"
import { successToast, dangerToast } from "@/lib/toast"

/** Warn this many days before the LinkedIn token runs out (LinkedIn gives standard apps no refresh). */
const LINKEDIN_WARN_DAYS = 7

/**
 * A notice that closes takes the focused button with it, which would drop keyboard focus to <body>.
 * Move focus to the page heading first (made focusable if RouteFocus hasn't done so yet).
 */
function focusPageHeading() {
    const heading = document.querySelector<HTMLElement>("main h1")
    if (!heading) return
    if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1")
    heading.focus()
}

/**
 * Account notices shown at the top of every app page: "verify your email" for email/password accounts,
 * and "LinkedIn expires soon / expired". Each can be hidden for the rest of the browser session.
 */
export function AccountNotices() {
    const { user, profile } = useAuth()
    const [hidden, setHidden] = React.useState<Record<string, boolean>>({})

    React.useEffect(() => {
        try {
            setHidden(JSON.parse(sessionStorage.getItem("ll_hidden_notices") ?? "{}"))
        } catch {
            // Storage unavailable: show everything.
        }
    }, [])

    const hide = (key: string) => {
        focusPageHeading()
        const next = { ...hidden, [key]: true }
        setHidden(next)
        try {
            sessionStorage.setItem("ll_hidden_notices", JSON.stringify(next))
        } catch {
            // Ignore: the notice just comes back on reload.
        }
    }

    // Only email/password accounts verify an address; Google and LinkedIn sign-ins are already verified.
    const needsVerification = !!user && !user.emailVerified && user.providerData.some((p) => p.providerId === "password")

    const { data: linkedin } = useQuery({
        queryKey: queryKeys.integrations.linkedinStatus(user?.uid ?? ""),
        queryFn: getLinkedInConnectionStatus,
        enabled: !!user && !!profile?.linkedin,
        staleTime: 60 * 60 * 1000,
        retry: false,
    })
    const days = linkedin?.connected ? daysUntil(linkedin.expiresAt) : null
    const linkedinNotice = linkedin?.connected && (linkedin.expired || (days !== null && days <= LINKEDIN_WARN_DAYS))

    const ai = useAiBlocked(user?.uid)
    const showAi = ai.blocked && !hidden.ai
    const showVerify = needsVerification && !hidden.verify
    const showLinkedIn = !!linkedinNotice && !hidden[`linkedin-${linkedin?.expiresAt}`]
    if (!showVerify && !showLinkedIn && !showAi) return null

    return (
        <div className="mb-4 space-y-3">
            {showAi && (
                <Notice
                    icon={<Coins className="h-4 w-4" aria-hidden="true" />}
                    title="AI is paused: no credits left"
                    text={`${ai.keyProblem ? "Your default AI key isn't working. " : ""}Autopilot, Create Post and Ask LinkedLoom are paused (images always need credits). Add your own Google Gemini key to continue now, or wait for your free credits to refill on ${nextRefillLabel()}. Need more credits? Contact us.`}
                    onHide={() => hide("ai")}
                >
                    <Button asChild size="sm" className="h-9">
                        <Link href={Routes.SETTINGS_AI_KEYS}>{ai.keyProblem ? "Fix AI keys" : "Add an AI key"}</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline" className="h-9">
                        <Link href={Routes.SETTINGS_CONTACT}>Contact us</Link>
                    </Button>
                </Notice>
            )}
            {showVerify && <VerifyEmailNotice email={user?.email ?? ""} onHide={() => hide("verify")} />}
            {showLinkedIn && (
                <Notice
                    icon={<Linkedin className="h-4 w-4" aria-hidden="true" />}
                    title={linkedin!.expired ? "Your LinkedIn connection has expired" : `Your LinkedIn connection expires ${days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`}`}
                    text={linkedin!.expired
                        ? "Scheduled posts can't be published until you reconnect. It takes a few seconds."
                        : "Reconnect before then so scheduled posts keep publishing. LinkedIn asks every 60 days."}
                    onHide={() => hide(`linkedin-${linkedin?.expiresAt}`)}
                >
                    <Button asChild size="sm" className="h-9">
                        <Link href={Routes.SETTINGS_CONNECTIONS}>Reconnect LinkedIn</Link>
                    </Button>
                </Notice>
            )}
        </div>
    )
}

function VerifyEmailNotice({ email, onHide }: { email: string; onHide: () => void }) {
    const [busy, setBusy] = React.useState<"send" | "check" | null>(null)
    const [verified, setVerified] = React.useState(false)

    const resend = async () => {
        setBusy("send")
        try {
            await api.firebaseService.sendVerificationEmail()
            successToast(`Verification email sent to ${email}.`)
        } catch {
            dangerToast("We couldn't send the email. Wait a few minutes and try again.")
        } finally {
            setBusy(null)
        }
    }

    const check = async () => {
        setBusy("check")
        try {
            if (await api.firebaseService.refreshEmailVerified()) {
                focusPageHeading()
                setVerified(true)
                successToast("Email verified. Thanks!")
            } else {
                dangerToast("Not verified yet. Open the link in the email, then try again.")
            }
        } catch {
            dangerToast("We couldn't check right now. Try again in a moment.")
        } finally {
            setBusy(null)
        }
    }

    if (verified) return null
    return (
        <Notice
            icon={<MailCheck className="h-4 w-4" aria-hidden="true" />}
            title="Verify your email"
            text={`We sent a link to ${email}. Verifying lets you sign in with LinkedIn too and helps us reach you about your account.`}
            onHide={onHide}
        >
            <Button size="sm" className="h-9" onClick={resend} disabled={busy !== null}>
                {busy === "send" ? "Sending…" : "Resend email"}
            </Button>
            <Button size="sm" variant="outline" className="h-9" onClick={check} disabled={busy !== null}>
                {busy === "check" ? "Checking…" : "I've verified"}
            </Button>
        </Notice>
    )
}

function Notice({ icon, title, text, onHide, children }: { icon: React.ReactNode; title: string; text: string; onHide: () => void; children: React.ReactNode }) {
    const titleId = React.useId()
    return (
        <section aria-labelledby={titleId} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-foreground">{icon}</span>
                <div>
                    <h2 id={titleId} className="text-sm font-semibold text-foreground">{title}</h2>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{text}</p>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                {children}
                <Button size="sm" variant="ghost" className="h-9 text-muted-foreground" onClick={onHide}>
                    Not now
                </Button>
            </div>
        </section>
    )
}
