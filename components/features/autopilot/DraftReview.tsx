"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarClock, CalendarX, Check, Copy, ExternalLink, FilePlus2, Loader2, RefreshCw, RotateCcw, Send, ShieldCheck, X } from "lucide-react";
import { SharedAlertDialog } from "@/components/shared/SharedAlertDialog";
import { OVERDUE_AFTER_MIN } from "@/lib/posts/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useApprovalPreview } from "@/lib/query/hooks/use-research";
import { Routes } from "@/lib/routes";
import { successToast } from "@/lib/toast";
import type { ContentItem } from "@/types/research";

const MAX = 3000;
const MIN_TEXT = 40;
const SECONDARY = "h-9 rounded-lg px-3 text-xs font-medium";

/** "Thu 18 Dec, 08:30 CET" in the viewer's (or a given) time zone. */
export const formatSlot = (value: Date | string, timeZone?: string) =>
    new Date(value).toLocaleString(undefined, { timeZone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });

export type DraftStageKey = "rejected" | "pending" | "publishing" | "published" | "failed" | "check" | "missed" | "scheduled";

/** What a draft shows for each stage of its life (label always carries the meaning, not just the colour). */
export function stageOf(item: ContentItem): { key: DraftStageKey; label: string; variant: "outline" | "scheduled" | "published" | "draft" } {
    if (item.approvalStatus === "rejected") return { key: "rejected", label: "Rejected", variant: "outline" };
    if (item.approvalStatus !== "approved") return { key: "pending", label: item.demo ? "Voice sample" : "Needs review", variant: item.demo ? "outline" : "scheduled" };
    switch (item.state) {
        case "PUBLISHING": return { key: "publishing", label: "Publishing…", variant: "scheduled" };
        case "PUBLISHED": return { key: "published", label: "Published", variant: "published" };
        case "FAILED": return { key: "failed", label: "Not published", variant: "outline" };
        case "RECONCILIATION_REQUIRED": return { key: "check", label: "Needs your check", variant: "draft" };
        case "MISSED": return { key: "missed", label: "Missed · your call", variant: "draft" };
        default:
            // Still queued but well past its time: the scheduler hasn't published it.
            if (item.scheduledFor && Date.now() - item.scheduledFor.getTime() > OVERDUE_AFTER_MIN * 60_000) {
                return { key: "scheduled", label: `Overdue · ${formatSlot(item.scheduledFor)}`, variant: "draft" };
            }
            return { key: "scheduled", label: item.scheduledFor ? `Scheduled · ${formatSlot(item.scheduledFor)}` : "Scheduled", variant: "scheduled" };
    }
}

interface DraftReviewProps {
    item: ContentItem;
    personaName?: string;
    busy?: boolean;
    /** Approve into the persona's next free posting slot. */
    approving?: boolean;
    onApproveNow: () => void;
    /** Open the time picker (approve at another time, or reschedule). */
    onPickTime: () => void;
    onSave: (text: string) => void;
    onReject: () => void;
    onRestore: () => void;
    onExport: () => void;
    onUnschedule: () => void;
    /** Answer "did this post go out?" for a post we couldn't confirm. */
    onResolve: (outcome: "published" | "retry" | "failed") => void;
    /** Publish a held-back (MISSED) post right now. */
    onPublishNow: () => void;
    /** "It's not on LinkedIn": publish a PUBLISHED post again. */
    onRepublish: () => void;
}

/**
 * Focused review of one Autopilot draft: editable post text, its sources and quoted evidence, and the publishing
 * decision in the same place. Mount with `key={id-version}` so the editor resets when the saved text changes.
 */
export function DraftReview({ item, personaName, busy, approving, onApproveNow, onPickTime, onSave, onReject, onRestore, onExport, onUnschedule, onResolve, onPublishNow, onRepublish }: DraftReviewProps) {
    const saved = item.variants.linkedin.text;
    const [text, setText] = useState(saved);
    const [confirmRepublish, setConfirmRepublish] = useState(false);
    const stage = stageOf(item);
    const sample = !!item.demo;
    const pending = stage.key === "pending";
    // Text can change while the draft is in review or still waiting in the queue.
    const editable = pending || stage.key === "scheduled" || stage.key === "missed";
    const dirty = text.trim() !== saved;
    const tags = item.hashtags.map((hashtag) => `#${hashtag}`).join(" ");
    const canApprove = pending && !sample;
    const { data: preview, isLoading: previewLoading, error: previewError } = useApprovalPreview(item.id, canApprove);
    const lockedBy = busy || approving;

    return (
        <div className="flex min-h-full flex-col">
            <SheetHeader className="space-y-2 border-b border-border px-5 pb-4 pt-5 text-left">
                <div className="flex flex-wrap items-center gap-2 pr-8">
                    <Badge variant={stage.variant} className="text-[10px]">{stage.label}</Badge>
                    {sample ? (
                        !pending && <Badge variant="outline" className="text-[10px]">Voice sample</Badge>
                    ) : (
                        <Badge variant="published" className="text-[10px]"><ShieldCheck className="mr-1 h-3 w-3" />Fact-checked · {item.qualityScore}/100</Badge>
                    )}
                    {item.edited && <Badge variant="outline" className="text-[10px]">Edited</Badge>}
                    {item.approvedBy === "autopilot" && <Badge variant="outline" className="text-[10px]">Scheduled by auto-publish</Badge>}
                </div>
                <SheetTitle className="text-base font-semibold leading-snug text-foreground">{item.topic || "Untitled draft"}</SheetTitle>
                <SheetDescription className="text-xs text-muted-foreground">
                    {personaName ? `${personaName} · ` : ""}{sample ? "Voice sample, not researched" : "From research"}{item.createdAt ? ` · ${item.createdAt.toLocaleString()}` : ""}
                </SheetDescription>
            </SheetHeader>

            <div className="flex-1 space-y-5 px-5 py-5">
                {stage.key === "check" && (
                    <div className="space-y-2 rounded-lg border border-orange-500/30 bg-orange-500/10 p-3">
                        <p className="flex items-start gap-2 text-xs leading-relaxed text-orange-800 dark:text-orange-200">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            {item.publishError ?? "We couldn't confirm whether LinkedIn published this post."} Open your LinkedIn profile, then tell us.
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <Button size="sm" disabled={busy} onClick={() => onResolve("published")} className={SECONDARY}><Check className="mr-1 h-3.5 w-3.5" />Yes, it&apos;s live</Button>
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => onResolve("retry")} className={SECONDARY}><Send className="mr-1 h-3.5 w-3.5" />No – publish it now</Button>
                            <Button size="sm" variant="ghost" disabled={busy} onClick={() => onResolve("failed")} className={`${SECONDARY} text-destructive`}>No – leave it</Button>
                        </div>
                    </div>
                )}
                {stage.key === "missed" && (
                    <div className="space-y-2 rounded-lg border border-orange-500/30 bg-orange-500/10 p-3">
                        <p className="flex items-start gap-2 text-xs leading-relaxed text-orange-800 dark:text-orange-200">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            {item.publishError ?? "This post was too late to publish on its own, so it was held back."}
                        </p>
                        <div className="flex flex-wrap gap-2">
                            <Button size="sm" disabled={busy || dirty} onClick={onPublishNow} className={SECONDARY}><Send className="mr-1 h-3.5 w-3.5" />Publish now</Button>
                            <Button size="sm" variant="outline" disabled={busy || dirty} onClick={onPickTime} className={SECONDARY}><CalendarClock className="mr-1 h-3.5 w-3.5" />Reschedule</Button>
                            <Button size="sm" variant="ghost" disabled={busy} onClick={onUnschedule} className={`${SECONDARY} text-destructive`}><CalendarX className="mr-1 h-3.5 w-3.5" />Unschedule</Button>
                        </div>
                    </div>
                )}
                {stage.key === "failed" && item.publishError && (
                    <p className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs leading-relaxed text-red-700 dark:text-red-300">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{item.publishError}
                    </p>
                )}
                {stage.key === "published" && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        {item.publishedUrl && (
                            <a href={item.publishedUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                                View on LinkedIn<ExternalLink className="h-3 w-3" />
                            </a>
                        )}
                        <button type="button" disabled={busy} onClick={() => setConfirmRepublish(true)} className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline disabled:opacity-50 dark:text-amber-300">
                            <RefreshCw className="h-3 w-3" />Not on LinkedIn? Publish again
                        </button>
                    </div>
                )}

                <section className="space-y-2" aria-labelledby={`post-text-${item.id}`}>
                    <div className="flex items-center justify-between gap-2">
                        <h3 id={`post-text-${item.id}`} className="text-xs font-semibold text-foreground">Post text</h3>
                        <span className="text-[11px] tabular-nums text-muted-foreground">{text.length}/{MAX}</span>
                    </div>
                    <Textarea value={text} rows={11} maxLength={MAX} disabled={lockedBy || !editable} onChange={(event) => setText(event.target.value)} aria-labelledby={`post-text-${item.id}`}
                        className="min-h-[220px] resize-y rounded-lg text-[13px] leading-relaxed" />
                    {tags && <p className="text-[11px] text-primary">{tags}</p>}
                    {dirty && editable && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Button size="sm" disabled={lockedBy || text.trim().length < MIN_TEXT} onClick={() => onSave(text.trim())} className={SECONDARY}><Check className="mr-1 h-3.5 w-3.5" />Save changes</Button>
                            <Button size="sm" variant="ghost" disabled={lockedBy} onClick={() => setText(saved)} className={SECONDARY}>Discard</Button>
                            {text.trim().length < MIN_TEXT && <span className="text-[11px] text-muted-foreground">Write at least {MIN_TEXT} characters.</span>}
                        </div>
                    )}
                </section>

                {canApprove && (
                    <section aria-labelledby={`schedule-${item.id}`} className="space-y-3 rounded-xl border border-border bg-muted/40 p-4">
                        <h3 id={`schedule-${item.id}`} className="text-xs font-semibold text-foreground">Schedule on LinkedIn</h3>
                        {previewLoading ? (
                            <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Finding the next free posting slot…</p>
                        ) : previewError || !preview ? (
                            <p className="text-xs text-muted-foreground">Approving picks this persona&apos;s next free posting slot. You&apos;ll see the exact time as soon as it&apos;s scheduled.</p>
                        ) : preview.blocker ? (
                            <div className="space-y-2">
                                <p className="flex items-start gap-2 text-xs leading-relaxed text-orange-800 dark:text-orange-200"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{preview.blocker}</p>
                                {(!preview.linkedinConnected || preview.linkedinExpired) && (
                                    <Button asChild size="sm" variant="outline" className={SECONDARY}>
                                        <Link href={Routes.SETTINGS_CONNECTIONS}>{preview.linkedinExpired ? "Reconnect LinkedIn" : "Connect LinkedIn"}</Link>
                                    </Button>
                                )}
                            </div>
                        ) : preview.suggestedAt ? (
                            <div>
                                <p className="text-[11px] font-medium text-muted-foreground">Next free posting slot</p>
                                <p className="mt-0.5 text-sm font-semibold text-foreground">{formatSlot(preview.suggestedAt, preview.timezone)}</p>
                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                    {preview.timezone}. Approving schedules it on your LinkedIn for this slot; you can edit, reschedule or unschedule it until then.
                                </p>
                            </div>
                        ) : (
                            <p className="text-xs text-muted-foreground">No free posting slot in the next 14 days. Pick a time instead.</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                            <Button disabled={lockedBy || dirty || !preview || !!preview.blocker || !preview.suggestedAt} onClick={onApproveNow} className="h-10 rounded-lg px-4 text-sm font-semibold">
                                {approving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Approve &amp; schedule
                            </Button>
                            <Button variant="outline" disabled={lockedBy || dirty || !!preview?.blocker} onClick={onPickTime} className="h-10 rounded-lg px-3 text-sm">
                                <CalendarClock className="mr-2 h-4 w-4" />Pick another time
                            </Button>
                        </div>
                        {dirty && <p className="text-[11px] text-muted-foreground">Save or discard your changes before approving.</p>}
                    </section>
                )}

                {sample ? (
                    <p className="rounded-lg border border-dashed border-border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                        This voice sample shows how the persona writes. It wasn&apos;t researched, so it can&apos;t be scheduled. Sources, quoted evidence and a fact-check score appear on drafts from real research. You can still edit it, copy it or save it to Posts as a normal draft.
                    </p>
                ) : (
                    <section className="space-y-2" aria-labelledby={`sources-${item.id}`}>
                        <h3 id={`sources-${item.id}`} className="text-xs font-semibold text-foreground">Sources and supporting quotes ({item.sources.length})</h3>
                        {item.sources.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No sources were stored for this draft.</p>
                        ) : (
                            <ul className="space-y-2">
                                {item.sources.map((source) => (
                                    <li key={source.url} className="rounded-lg border border-border bg-card p-3">
                                        <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:text-primary hover:underline">
                                            {source.title || source.domain}<ExternalLink className="h-3 w-3" />
                                        </a>
                                        <p className="mt-0.5 text-[11px] text-muted-foreground">{source.domain}{source.publishedAt ? ` · ${source.publishedAt.toLocaleDateString()}` : ""}</p>
                                        {source.quote && <p className="mt-2 border-l-2 border-primary/40 pl-3 text-xs italic text-muted-foreground">“{source.quote}”</p>}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                )}
            </div>

            <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-border bg-card px-5 py-3">
                {pending && (
                    item.exportedPostId ? (
                        <Button asChild size="sm" variant="outline" className={SECONDARY}>
                            <Link href={`${Routes.SCHEDULE}?tab=drafts`}><FilePlus2 className="mr-1 h-3.5 w-3.5" />Saved to Posts · open drafts</Link>
                        </Button>
                    ) : (
                        <Button size="sm" variant="outline" disabled={lockedBy || dirty} onClick={onExport} className={SECONDARY} title={dirty ? "Save your changes first" : undefined}>
                            <FilePlus2 className="mr-1 h-3.5 w-3.5" />Save to Posts as draft
                        </Button>
                    )
                )}
                {(stage.key === "scheduled" || stage.key === "failed") && (
                    <>
                        <Button size="sm" variant="outline" disabled={lockedBy || dirty} onClick={onPickTime} className={SECONDARY}>
                            <CalendarClock className="mr-1 h-3.5 w-3.5" />{stage.key === "failed" ? "Schedule again" : "Reschedule"}
                        </Button>
                        <Button size="sm" variant="ghost" disabled={lockedBy} onClick={onUnschedule} className={`${SECONDARY} text-destructive`}>
                            <CalendarX className="mr-1 h-3.5 w-3.5" />Unschedule
                        </Button>
                    </>
                )}
                <Button size="sm" variant="outline" className={SECONDARY} onClick={async () => {
                    await navigator.clipboard.writeText(tags ? `${saved}\n\n${tags}` : saved);
                    successToast("Copied.");
                }}>
                    <Copy className="mr-1 h-3.5 w-3.5" />Copy
                </Button>
                {stage.key === "rejected" && <Button size="sm" variant="outline" disabled={lockedBy} onClick={onRestore} className={SECONDARY}><RotateCcw className="mr-1 h-3.5 w-3.5" />Restore</Button>}
                {pending && <Button size="sm" variant="ghost" disabled={lockedBy} onClick={onReject} className={`${SECONDARY} ml-auto text-destructive hover:bg-destructive/10`}><X className="mr-1 h-3.5 w-3.5" />Reject</Button>}
            </div>

            <SharedAlertDialog
                open={confirmRepublish}
                onOpenChange={setConfirmRepublish}
                title="Publish this post again?"
                description="Only do this if you checked your LinkedIn profile and the post isn't there. If it is still live, this will post a duplicate."
                confirmText="Publish again"
                onConfirm={onRepublish}
            />
        </div>
    );
}
