"use client"

import Link from "next/link"
import { CheckCircle2, FileText, Inbox, Loader2, Search, ShieldCheck, Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useRunPersonaDemo } from "@/lib/query/hooks/use-research"
import { Routes } from "@/lib/routes"

export interface DemoPersona {
    id: string
    name: string
    ai?: { connectionId?: string }
}

interface PersonaDemoDialogProps {
    persona: DemoPersona
    userId?: string
    open: boolean
    onOpenChange: (open: boolean) => void
    /** Shown right after creating the persona: friendlier heading + "Skip for now". */
    justCreated?: boolean
}

const HOW_IT_WORKS = [
    { icon: Search, title: "Research", text: "Before each posting window the persona reads your feeds (and web search, if on)." },
    { icon: ShieldCheck, title: "Write & fact-check", text: "It drafts posts in its voice, citing sources, and drops any claim it can't back up." },
    { icon: Inbox, title: "Your approval", text: "Drafts wait in the Autopilot drafts inbox. You edit, reject, or approve them to schedule on LinkedIn. You approve every draft unless you turn on auto-publish for this persona." },
]

/**
 * "Create voice samples": shows how a persona writes and how drafts reach the inbox by writing sample drafts
 * right away (one AI call). They're stored with `demo: true`, labelled "Voice sample", and can't be scheduled.
 */
export function PersonaDemoDialog({ persona, userId, open, onOpenChange, justCreated }: PersonaDemoDialogProps) {
    const demo = useRunPersonaDemo(userId)
    const result = demo.data

    const close = (value: boolean) => {
        if (demo.isPending) return // keep the dialog while the demo is being written
        if (!value) demo.reset()
        onOpenChange(value)
    }

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        {justCreated ? <CheckCircle2 className="h-5 w-5 text-[#357d72]" /> : <Sparkles className="h-5 w-5 text-[#357d72]" />}
                        {justCreated ? `“${persona.name}” is ready. Create voice samples?` : `Create voice samples for “${persona.name}”`}
                    </DialogTitle>
                    <DialogDescription>
                        See how this persona writes and how drafts arrive for review. This writes 2 sample posts in its voice right now and puts them in your
                        drafts inbox, marked <strong>Voice sample</strong>. Samples aren&apos;t researched and can&apos;t be scheduled. It uses one AI call ({persona.ai?.connectionId ? "billed to your own key" : "a few LinkedLoom credits"}).
                    </DialogDescription>
                </DialogHeader>

                {!result && (
                    <ol className="grid gap-3 sm:grid-cols-3">
                        {HOW_IT_WORKS.map(({ icon: Icon, title, text }, i) => (
                            <li key={title} className="rounded-xl border border-[#e2e6ea] bg-[#fafbfb] p-3">
                                <div className="flex items-center gap-2 text-xs font-semibold text-[#283139]">
                                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#e8f3f0] text-[#2b6a60]"><Icon className="h-3.5 w-3.5" /></span>
                                    {i + 1}. {title}
                                </div>
                                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">{text}</p>
                            </li>
                        ))}
                    </ol>
                )}

                {demo.isPending && (
                    <div className="flex items-center gap-3 rounded-xl border border-[#e2e6ea] bg-white p-4 text-sm text-[#59656d]" role="status">
                        <Loader2 className="h-4 w-4 animate-spin text-[#357d72]" /> Writing 2 sample drafts in {persona.name}&apos;s voice…
                    </div>
                )}

                {result && (
                    <div className="space-y-3">
                        <p className="flex items-center gap-2 text-sm font-medium text-[#283139]">
                            <Inbox className="h-4 w-4 text-[#357d72]" /> {result.drafts.length} voice samples are in your drafts inbox
                        </p>
                        {result.drafts.map((draft, i) => (
                            <div key={i} className="space-y-2 rounded-xl border border-[#e2e6ea] bg-white p-4">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="outline" className="text-[9px]">Voice sample</Badge>
                                    <span className="text-[11px] font-semibold text-[#38434a]">{draft.angle}</span>
                                </div>
                                <p className="line-clamp-6 whitespace-pre-wrap text-[13px] leading-relaxed text-[#303a40]">{draft.post}</p>
                                {draft.hashtags.length > 0 && <p className="text-[11px] text-[#357d72]">{draft.hashtags.map((h) => `#${h}`).join(" ")}</p>}
                            </div>
                        ))}
                        <p className="text-[11px] leading-relaxed text-muted-foreground">
                            Drafts from real research look the same, plus their sources, quoted evidence and a fact-check score. Open the inbox to try editing, rejecting or
                            saving a sample to Posts as a draft.
                            {result.billingMode === "managed" ? ` These samples used ${result.credits} credit${result.credits === 1 ? "" : "s"}.` : " These samples were billed to your own key."}
                        </p>
                    </div>
                )}

                <DialogFooter className="gap-2 sm:gap-2">
                    {result ? (
                        <>
                            <Button variant="outline" onClick={() => close(false)}>Done</Button>
                            <Button asChild className="bg-[#357d72] text-white hover:bg-[#286c63]">
                                <Link href={Routes.AUTOPILOT_DRAFTS} onClick={() => close(false)}><FileText className="mr-2 h-4 w-4" />Open drafts inbox</Link>
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button variant="outline" onClick={() => close(false)} disabled={demo.isPending}>{justCreated ? "Skip for now" : "Cancel"}</Button>
                            <Button onClick={() => demo.mutate(persona.id)} disabled={demo.isPending} className="bg-[#357d72] text-white hover:bg-[#286c63]">
                                {demo.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                                {demo.isPending ? "Writing samples…" : "Create voice samples"}
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
