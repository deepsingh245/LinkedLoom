"use client"

import { useState } from "react"
import Link from "next/link"
import { Power } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Routes } from "@/lib/routes"
import { cn } from "@/lib/utils"

interface KillSwitchProps {
    enabled: boolean
    pending?: boolean
    /** Approved Autopilot posts still waiting in the publishing queue. Stop all does not unschedule these. */
    queuedPosts?: number
    onChange: (enabled: boolean) => void
}

/**
 * Workspace-wide Autopilot switch ("Stop all"). What stopping does (verified in functions/src/autopilot):
 * new and running research stop, drafts can't be approved and auto-publish can't schedule anything.
 * Posts that are already scheduled stay in the queue and still publish unless they are unscheduled.
 */
export function KillSwitch({ enabled, pending, queuedPosts = 0, onChange }: KillSwitchProps) {
    const [confirmOff, setConfirmOff] = useState(false)
    const queued = queuedPosts === 1 ? "1 scheduled Autopilot post" : `${queuedPosts} scheduled Autopilot posts`

    return (
        <div
            data-autopilot-guide="stop"
            role="status"
            className={cn(
                "flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between",
                enabled ? "border-border bg-card" : "border-red-500/30 bg-red-500/5"
            )}
        >
            <div className="flex items-start gap-3">
                <Power className={cn("mt-0.5 h-5 w-5 shrink-0", enabled ? "text-primary" : "text-red-600 dark:text-red-400")} aria-hidden="true" />
                <div>
                    <p className="text-sm font-semibold text-foreground">{enabled ? "Autopilot is available" : "Autopilot is stopped"}</p>
                    <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-muted-foreground">
                        {enabled
                            ? "Active personas can research and you can approve drafts. Stop all halts research and approvals for every persona at once."
                            : "No research runs and no draft can be approved until you turn it back on. Your personas, drafts and settings are kept."}
                    </p>
                    {!enabled && queuedPosts > 0 && (
                        <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-foreground">
                            {queued} will still publish as planned.{" "}
                            <Link href={`${Routes.AUTOPILOT}?inbox=scheduled#approval`} className="font-semibold text-primary underline underline-offset-2">Review or unschedule them</Link>
                        </p>
                    )}
                </div>
            </div>
            <Button
                variant={enabled ? "outline" : "default"}
                size="sm"
                className="h-9 shrink-0 self-start rounded-lg px-4 text-xs sm:self-auto"
                disabled={pending}
                onClick={() => (enabled ? setConfirmOff(true) : onChange(true))}
            >
                {enabled ? "Stop all" : "Turn Autopilot back on"}
            </Button>

            <AlertDialog open={confirmOff} onOpenChange={setConfirmOff}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Stop Autopilot for every persona?</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                            <div className="space-y-2 text-sm text-muted-foreground">
                                <p>Research stops right away, including runs in progress, and drafts can&apos;t be approved or auto-published.</p>
                                <p>
                                    <strong className="font-semibold text-foreground">Posts already scheduled are not cancelled.</strong>{" "}
                                    {queuedPosts > 0 ? `${queued} will still publish` : "Anything already scheduled will still publish"} unless you unschedule it from the Scheduled tab of the drafts inbox.
                                </p>
                                <p>Your personas, drafts and settings are kept. You can turn Autopilot back on at any time.</p>
                            </div>
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => onChange(false)}>Stop all</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
