"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, AudioLines, ChevronDown, Coins, FileCheck2, KeyRound, Pause, Plus, Search, Settings2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CompanyContextCard } from "@/components/features/autopilot/CompanyContextCard";
import { PublishingHealthBanner } from "@/components/features/publishing/PublishingHealthBanner";
import { DraftsPanel } from "@/components/features/autopilot/DraftsPanel";
import { RunsPanel } from "@/components/features/autopilot/RunsPanel";
import { KillSwitch } from "@/components/features/autopilot/KillSwitch";
import { PersonaCard } from "@/components/features/autopilot/PersonaCard";
import { QueryError } from "@/components/features/autopilot/QueryError";
import { RunResearchDialog } from "@/components/features/autopilot/RunResearchDialog";
import { TestGenerateDialog } from "@/components/features/autopilot/TestGenerateDialog";
import { PersonaDemoDialog } from "@/components/features/autopilot/PersonaDemoDialog";
import { AutoPublishDialog } from "@/components/features/autopilot/AutoPublishDialog";
import { useAuth } from "@/components/providers/auth-provider";
import { useAutopilotSettings, useDeletePersona, usePersonas, useSetAutopilotEnabled, useSetPersonaStatus } from "@/lib/query/hooks/use-autopilot";
import { countScheduledRunAlerts, useContentItems, useRuns, useSetPersonaApprovalMode } from "@/lib/query/hooks/use-research";
import { useScheduledPosts } from "@/lib/query/hooks/use-posts";
import { isAutopilotPost, isQueued } from "@/lib/posts/status";
import { nextStep, realPendingCount } from "@/lib/autopilot/review";
import { Routes } from "@/lib/routes";
import { requestAutopilotGuideReplay } from "@/lib/starter-helper";
import { PERSONA_LIMITS } from "@/lib/schemas/persona";
import type { Persona } from "@/types/autopilot";

export default function AutopilotPage() {
    const { user } = useAuth();
    const { data: personas = [], isLoading: personasLoading, error: personasError, refetch: refetchPersonas } = usePersonas(user?.uid);
    const { data: settings } = useAutopilotSettings(user?.uid);
    const { data: runs = [] } = useRuns(user?.uid);
    const { data: drafts = [], isLoading: draftsLoading } = useContentItems(user?.uid);
    const { data: scheduledPosts = [] } = useScheduledPosts(user?.uid);
    const setStatus = useSetPersonaStatus(user?.uid);
    const setApprovalMode = useSetPersonaApprovalMode(user?.uid);
    const [modeFor, setModeFor] = useState<Persona | null>(null);
    const deletePersona = useDeletePersona(user?.uid);
    const setEnabled = useSetAutopilotEnabled(user?.uid);
    const [showArchived, setShowArchived] = useState(false);
    const [testing, setTesting] = useState<Persona | null>(null);
    const [demoing, setDemoing] = useState<Persona | null>(null);
    const [researching, setResearching] = useState<Persona | null>(null);

    // Deep links (#approval, #personas, #research) point into this page; scroll once the sections exist.
    useEffect(() => {
        if (personasLoading) return;
        const id = window.location.hash.slice(1);
        if (id) document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, [personasLoading]);

    const live = personas.filter((persona) => persona.status !== "archived");
    const active = live.filter((persona) => persona.status === "active");
    const archived = personas.filter((persona) => persona.status === "archived");
    const realPending = realPendingCount(drafts);
    const runAlerts = countScheduledRunAlerts(runs);
    const atLimit = live.length >= PERSONA_LIMITS.personasPerWorkspace;
    const busyId = (setStatus.isPending && setStatus.variables?.personaId) || (deletePersona.isPending && deletePersona.variables);
    const enabled = settings?.autopilotEnabled ?? true;
    const queuedAutopilotPosts = scheduledPosts.filter((post) => isAutopilotPost(post) && isQueued(post)).length;
    const step = nextStep({ personas, autopilotEnabled: enabled, realPending });
    const showInbox = live.length > 0 || drafts.length > 0;

    if (personasLoading) {
        return (
            <div className="mx-auto w-full max-w-[1440px] space-y-6">
                <Skeleton className="h-16 w-2/3 rounded-xl" />
                <Skeleton className="h-20 rounded-xl" />
                <Skeleton className="h-64 rounded-xl" />
            </div>
        );
    }

    const newPersonaButton = atLimit ? (
        <Button disabled variant="outline" title={`Archive a persona to create a new one (limit ${PERSONA_LIMITS.personasPerWorkspace})`} className="h-9 rounded-lg px-3 text-xs"><Plus className="mr-2 h-4 w-4" />New persona</Button>
    ) : (
        <Button asChild variant="outline" className="h-9 rounded-lg px-3 text-xs">
            <Link href={Routes.AUTOPILOT_NEW}><Plus className="mr-2 h-4 w-4" />New persona</Link>
        </Button>
    );

    return (
        <div className="mx-auto w-full max-w-[1440px] space-y-6 pb-5 text-foreground md:space-y-7">
            <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 data-autopilot-guide="intro" className="text-[26px] font-semibold tracking-[-0.035em] text-foreground md:text-[30px]">Autopilot</h1>
                    <p className="mt-1 max-w-[65ch] text-sm text-muted-foreground">Personas research your topics and write sourced LinkedIn drafts. You review them here and approve the ones to schedule.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="h-9 rounded-lg px-3 text-xs" onClick={requestAutopilotGuideReplay}>Start guide</Button>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button data-autopilot-guide="settings" variant="outline" className="h-9 self-start rounded-lg px-3 text-xs sm:self-auto">
                            <Settings2 className="mr-2 h-4 w-4" />Autopilot settings<ChevronDown className="ml-1.5 h-3.5 w-3.5" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuLabel className="text-xs text-muted-foreground">Autopilot settings</DropdownMenuLabel>
                        <DropdownMenuItem asChild><Link href={Routes.AUTOPILOT_STUDIO}><AudioLines className="mr-2 h-4 w-4" />Writing voices</Link></DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem asChild><Link href={Routes.AUTOPILOT_AI}><KeyRound className="mr-2 h-4 w-4" />AI keys</Link></DropdownMenuItem>
                        <DropdownMenuItem asChild><Link href={Routes.AUTOPILOT_CREDITS}><Coins className="mr-2 h-4 w-4" />Credits &amp; usage</Link></DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
                </div>
            </section>

            {runAlerts > 0 && (
                <Card className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm shadow-none" role="status">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                    <div className="flex-1 text-foreground">
                        <span className="font-semibold">{runAlerts} scheduled research run{runAlerts === 1 ? "" : "s"} need attention.</span> They failed or were skipped in the last 7 days.
                    </div>
                    <a href="#research" className="shrink-0 text-xs font-semibold text-foreground underline underline-offset-2">Review runs</a>
                </Card>
            )}

            <PublishingHealthBanner userId={user?.uid} />

            <KillSwitch enabled={enabled} pending={setEnabled.isPending} queuedPosts={queuedAutopilotPosts} onChange={(value) => setEnabled.mutate(value)} />

            <NextStepCard
                step={step}
                loading={draftsLoading}
                activePersonas={active}
                atLimit={atLimit}
                onResearch={setResearching}
            />

            {showInbox && (
                <section id="approval" data-autopilot-guide="inbox" className="scroll-mt-4" aria-label="Drafts inbox">
                    <Suspense fallback={<Skeleton className="h-48 rounded-xl" />}>
                        <DraftsPanel />
                    </Suspense>
                </section>
            )}

            <section id="personas" data-autopilot-guide="personas" className="scroll-mt-4 space-y-3 border-t border-border pt-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h2 className="text-base font-semibold text-foreground">Personas</h2>
                        <p className="mt-1 max-w-[65ch] text-xs text-muted-foreground">
                            Each persona has a role, topics, a writing voice and a posting schedule. {live.length > 0 && <>{active.length} active · {live.length - active.length} paused. </>}
                            <Link href={Routes.AUTOPILOT_STUDIO} className="font-medium text-primary underline-offset-2 hover:underline">Preview their writing voices</Link>
                        </p>
                    </div>
                    {live.length > 0 && newPersonaButton}
                </div>

                {personasError ? (
                    <QueryError what="your personas" error={personasError} onRetry={() => refetchPersonas()} />
                ) : live.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border p-5 text-xs text-muted-foreground">No personas yet. Set up Autopilot above to create your first one.</p>
                ) : (
                    <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                        {live.map((persona) => (
                            <PersonaCard
                                key={persona.id}
                                persona={persona}
                                autopilotEnabled={enabled}
                                onTest={() => setTesting(persona)}
                                onDemo={() => setDemoing(persona)}
                                onApprovalMode={() => setModeFor(persona)}
                                onResearch={enabled ? () => setResearching(persona) : undefined}
                                busy={busyId === persona.id}
                                onStatusChange={(status) => setStatus.mutate({ personaId: persona.id, status })}
                                onDelete={() => deletePersona.mutate(persona.id)}
                            />
                        ))}
                    </div>
                )}
            </section>

            {archived.length > 0 && (
                <section className="space-y-3 border-t border-border pt-4">
                    <Button variant="ghost" size="sm" onClick={() => setShowArchived((value) => !value)} className="h-8 px-2 text-xs text-muted-foreground">
                        {showArchived ? "Hide" : "Show"} archived personas ({archived.length})
                    </Button>
                    {showArchived && <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{archived.map((persona) => (
                        <PersonaCard key={persona.id} persona={persona} autopilotEnabled={enabled} busy={busyId === persona.id} onStatusChange={(status) => setStatus.mutate({ personaId: persona.id, status })} onDelete={() => deletePersona.mutate(persona.id)} />
                    ))}</div>}
                </section>
            )}

            <div data-autopilot-guide="context" className="border-t border-border pt-6">
                <CompanyContextCard userId={user?.uid} personas={personas} />
            </div>

            <section id="research" data-autopilot-guide="runs" className="scroll-mt-4 space-y-3 border-t border-border pt-6">
                <RunsPanel />
            </section>

            {researching && <RunResearchDialog persona={researching} userId={user?.uid} open={!!researching} onOpenChange={(open) => !open && setResearching(null)} />}
            {modeFor && (
                <AutoPublishDialog
                    personaName={modeFor.name}
                    mode={modeFor.publishing.approvalMode === "automatic" ? "automatic" : "manual"}
                    open={!!modeFor}
                    busy={setApprovalMode.isPending}
                    onOpenChange={(open) => !open && setModeFor(null)}
                    onConfirm={(mode) => setApprovalMode.mutate({ personaId: modeFor.id, mode }, { onSuccess: () => setModeFor(null) })}
                />
            )}
            {demoing && <PersonaDemoDialog persona={demoing} userId={user?.uid} open={!!demoing} onOpenChange={(open) => !open && setDemoing(null)} />}
            {testing && <TestGenerateDialog persona={testing} userId={user?.uid} open={!!testing} onOpenChange={(open) => !open && setTesting(null)} />}
        </div>
    );
}

/** The one thing to do next on this page, derived from personas, the workspace switch and real drafts. */
function NextStepCard({ step, loading, activePersonas, atLimit, onResearch }: {
    step: ReturnType<typeof nextStep>;
    loading: boolean;
    activePersonas: Persona[];
    atLimit: boolean;
    onResearch: (persona: Persona) => void;
}) {
    // The stopped banner above already carries the action for a stopped workspace.
    if (step.kind === "stopped") return null;
    if (loading && step.kind !== "setup") return <Skeleton className="h-20 rounded-xl" />;

    const shell = (icon: React.ReactNode, title: string, text: string, action: React.ReactNode) => (
        <Card data-autopilot-guide="next" className="flex flex-col gap-4 rounded-xl border border-primary/25 bg-primary/5 p-4 shadow-none sm:flex-row sm:items-center sm:justify-between md:p-5">
            <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</span>
                <div>
                    <h2 className="text-sm font-semibold text-foreground">{title}</h2>
                    <p className="mt-0.5 max-w-[65ch] text-xs leading-relaxed text-muted-foreground">{text}</p>
                </div>
            </div>
            <div className="shrink-0">{action}</div>
        </Card>
    );

    if (step.kind === "setup") {
        return shell(<Sparkles className="h-4 w-4" />, "Set up Autopilot",
            "Create a persona: who it writes as, the topics to research, its audience and when to post. Every draft waits for your approval unless you later turn on auto-publish for that persona.",
            atLimit ? null : <Button asChild className="h-10 rounded-lg px-4 text-sm font-semibold"><Link href={Routes.AUTOPILOT_NEW}><Plus className="mr-2 h-4 w-4" />Set up Autopilot</Link></Button>);
    }
    if (step.kind === "review") {
        return shell(<FileCheck2 className="h-4 w-4" />, `${step.count} draft${step.count === 1 ? "" : "s"} waiting for your review`,
            "Check the sources, edit if needed, then approve to schedule each post in its persona's next free LinkedIn slot.",
            <Button asChild className="h-10 rounded-lg px-4 text-sm font-semibold"><a href="#approval">Review drafts ({step.count})</a></Button>);
    }
    if (step.kind === "all-paused") {
        return shell(<Pause className="h-4 w-4" />, "All personas are paused",
            "Paused personas don't research. Resume one from its menu below to run research or let it research on schedule.",
            <Button asChild variant="outline" className="h-10 rounded-lg px-4 text-sm"><a href="#personas">Go to personas</a></Button>);
    }

    // research: no drafts waiting and at least one active persona.
    const researchAction = activePersonas.length === 1 ? (
        <Button onClick={() => onResearch(activePersonas[0])} className="h-10 rounded-lg px-4 text-sm font-semibold"><Search className="mr-2 h-4 w-4" />Run research now</Button>
    ) : (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button className="h-10 rounded-lg px-4 text-sm font-semibold"><Search className="mr-2 h-4 w-4" />Run research now<ChevronDown className="ml-1.5 h-4 w-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel className="text-xs text-muted-foreground">Choose a persona</DropdownMenuLabel>
                {activePersonas.map((persona) => <DropdownMenuItem key={persona.id} onClick={() => onResearch(persona)}>{persona.name}</DropdownMenuItem>)}
            </DropdownMenuContent>
        </DropdownMenu>
    );
    return shell(<Search className="h-4 w-4" />, "No drafts waiting",
        "Run research to find new sources for your topics and get fresh drafts to review. Scheduled research also runs on its own for personas that have it turned on.",
        researchAction);
}
