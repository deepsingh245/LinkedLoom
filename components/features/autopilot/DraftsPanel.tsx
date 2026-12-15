"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/use-router";
import { CheckCheck, ChevronRight, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/components/providers/auth-provider";
import { DraftReview, stageOf } from "@/components/features/autopilot/DraftReview";
import { ApproveDialog } from "@/components/features/autopilot/ApproveDialog";
import { QueryError } from "@/components/features/autopilot/QueryError";
import { usePersonas } from "@/lib/query/hooks/use-autopilot";
import {
    useApproveContent, useContentItems, useExportContentToDraft, useResolvePublishCheck, useSetContentStatus, useUnscheduleContent, useUpdateContentItem,
} from "@/lib/query/hooks/use-research";
import { usePublishPostById, useRepublishPost } from "@/lib/query/hooks/use-publishing";
import { bucketOf, countBuckets, excerptOf, needsAttentionCount, type InboxBucket } from "@/lib/autopilot/review";
import type { ContentItem } from "@/types/research";

type Filter = InboxBucket | "all";
const FILTERS: Filter[] = ["pending", "samples", "scheduled", "published", "rejected", "all"];
const LABELS: Record<Filter, string> = {
    pending: "To review",
    samples: "Voice samples",
    scheduled: "Scheduled",
    published: "Published",
    rejected: "Rejected",
    all: "All",
};

/**
 * Autopilot inbox: a compact list of drafts; selecting one opens a focused review (deep link: `?review=<id>`).
 * `?inbox=<filter>` opens a specific tab (e.g. from the Stop all banner).
 */
export function DraftsPanel() {
    const { user } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { data: items = [], isLoading, error, refetch } = useContentItems(user?.uid);
    const { data: personas = [] } = usePersonas(user?.uid);
    const update = useUpdateContentItem(user?.uid);
    const setStatus = useSetContentStatus(user?.uid);
    const exportDraft = useExportContentToDraft(user?.uid);
    const approve = useApproveContent(user?.uid);
    const unschedule = useUnscheduleContent(user?.uid);
    const resolve = useResolvePublishCheck(user?.uid);
    const publishNow = usePublishPostById(user?.uid);
    const republish = useRepublishPost(user?.uid);
    const [pickingTimeFor, setPickingTimeFor] = useState<ContentItem | null>(null);
    const [chosenFilter, setFilter] = useState<Filter | null>(null);
    const [personaFilter, setPersonaFilter] = useState("all");

    const counts = useMemo(() => countBuckets(items), [items]);
    const attention = useMemo(() => needsAttentionCount(items), [items]);
    const requested = searchParams.get("inbox") as Filter | null;
    // A new ?inbox= link (e.g. from the Stop all banner) wins over a tab picked earlier.
    const [lastRequested, setLastRequested] = useState(requested);
    if (requested !== lastRequested) {
        setLastRequested(requested);
        setFilter(null);
    }
    // Default tab: real drafts to review first; a sample-only inbox opens on the samples.
    const filter: Filter = chosenFilter
        ?? (requested && FILTERS.includes(requested) ? requested : counts.pending === 0 && counts.samples > 0 ? "samples" : "pending");

    const visible = useMemo(
        () => items.filter((item) => (filter === "all" || bucketOf(item) === filter) && (personaFilter === "all" || item.personaId === personaFilter)),
        [items, filter, personaFilter],
    );
    const personaName = (id: string) => personas.find((persona) => persona.id === id)?.name;
    const postIdOf = (item: ContentItem) => item.scheduledPostId ?? `autopilot_${item.id}`;

    const reviewId = searchParams.get("review");
    const reviewing = reviewId ? items.find((item) => item.id === reviewId) ?? null : null;
    // Where keyboard focus goes when the review closes: back to the draft row if it is still listed, otherwise the
    // draft that took its place (e.g. after approving, the draft leaves "To review"), otherwise the inbox heading.
    const lastReviewed = useRef<{ id: string; index: number } | null>(null);
    useEffect(() => {
        if (!reviewing) return;
        const index = visible.findIndex((item) => item.id === reviewing.id);
        if (index >= 0 || lastReviewed.current?.id !== reviewing.id) lastReviewed.current = { id: reviewing.id, index: Math.max(index, 0) };
    }, [reviewing, visible]);
    const returnFocusAfterReview = useCallback((event: Event) => {
        const last = lastReviewed.current;
        if (!last) return;
        event.preventDefault();
        const rows = [...document.querySelectorAll<HTMLElement>("[data-draft-row]")];
        const target = rows.find((row) => row.dataset.draftRow === last.id) ?? rows[Math.min(last.index, rows.length - 1)] ?? document.getElementById("drafts-inbox-heading");
        target?.focus();
    }, []);

    const setReview = useCallback((id: string | null) => {
        const params = new URLSearchParams(searchParams.toString());
        if (id) params.set("review", id);
        else params.delete("review");
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }, [pathname, router, searchParams]);

    const busyFor = (item: ContentItem) =>
        (update.isPending && update.variables?.contentId === item.id)
        || (setStatus.isPending && setStatus.variables?.contentId === item.id)
        || (exportDraft.isPending && exportDraft.variables === item.id)
        || (unschedule.isPending && unschedule.variables === item.id)
        || (publishNow.isPending && publishNow.variables === postIdOf(item))
        || (republish.isPending && republish.variables === postIdOf(item))
        || (resolve.isPending && resolve.variables?.postId === postIdOf(item));

    const visibleFilters = FILTERS.filter((value) => value !== "samples" || counts.samples > 0 || filter === "samples");

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h2 id="drafts-inbox-heading" tabIndex={-1} className="text-base font-semibold text-foreground outline-none">Drafts inbox</h2>
                    <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
                        Open a draft to check its sources, edit the text and approve it into the persona&apos;s next free LinkedIn slot. Drafts wait for your approval unless you turned on auto-publish for that persona.
                    </p>
                </div>
                {attention > 0 && <span className="text-xs font-medium text-orange-700 dark:text-orange-300">{attention} approved post{attention === 1 ? "" : "s"} need your attention</span>}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="inline-flex w-fit max-w-full flex-wrap rounded-lg border border-border bg-card p-1" role="group" aria-label="Filter drafts">
                    {visibleFilters.map((value) => {
                        const count = value === "all" ? items.length : counts[value];
                        return (
                            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
                                className={`rounded-md px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${filter === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
                                {LABELS[value]}<span className="ml-1.5 tabular-nums opacity-80">{count}</span>
                            </button>
                        );
                    })}
                </div>
                {personas.length > 1 && (
                    <Select value={personaFilter} onValueChange={setPersonaFilter}>
                        <SelectTrigger className="h-9 w-[210px] rounded-lg text-xs" aria-label="Filter by persona"><SelectValue placeholder="All personas" /></SelectTrigger>
                        <SelectContent className="border-border bg-popover text-popover-foreground">
                            <SelectItem value="all">All personas</SelectItem>
                            {personas.map((persona) => <SelectItem key={persona.id} value={persona.id}>{persona.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                )}
            </div>

            {isLoading ? (
                <div className="space-y-2">{Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-16 rounded-lg" />)}</div>
            ) : error ? (
                <QueryError what="your drafts" error={error} onRetry={() => refetch()} />
            ) : visible.length === 0 ? (
                <Card className="flex min-h-[180px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card p-8 text-center shadow-none">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">{items.length === 0 ? <FileText className="h-5 w-5" /> : <CheckCheck className="h-5 w-5" />}</span>
                    <div>
                        <h3 className="text-sm font-semibold text-foreground">{emptyTitle(filter, items.length)}</h3>
                        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">{emptyText(filter, items.length)}</p>
                    </div>
                </Card>
            ) : (
                <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                    {visible.map((item) => {
                        const stage = stageOf(item);
                        return (
                            <li key={item.id}>
                                <button type="button" data-draft-row={item.id} onClick={() => setReview(item.id)}
                                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-medium text-foreground">{excerptOf(item)}</span>
                                        <span className="mt-1 block truncate text-xs text-muted-foreground">
                                            {[personaName(item.personaId), item.topic, item.createdAt?.toLocaleDateString(undefined, { day: "numeric", month: "short" })].filter(Boolean).join(" · ")}
                                        </span>
                                    </span>
                                    <Badge variant={stage.variant} className="hidden shrink-0 text-[10px] sm:inline-flex" aria-hidden="true">{stage.label}</Badge>
                                    {/* Status is part of the row's name at every width (the badge is hidden on narrow screens). */}
                                    <span className="sr-only">, {stage.label}</span>
                                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                    <span className="sr-only">. Open review</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}

            <Sheet open={!!reviewing} onOpenChange={(open) => !open && setReview(null)}>
                <SheetContent side="right" className="w-full overflow-y-auto bg-card p-0 backdrop-blur-none sm:max-w-xl" onCloseAutoFocus={returnFocusAfterReview}>
                    {reviewing && (
                        <DraftReview
                            key={`${reviewing.id}-${reviewing.version}`}
                            item={reviewing}
                            personaName={personaName(reviewing.personaId)}
                            busy={!!busyFor(reviewing)}
                            approving={approve.isPending && approve.variables?.contentId === reviewing.id}
                            onApproveNow={() => approve.mutate({ contentId: reviewing.id })}
                            onPickTime={() => setPickingTimeFor(reviewing)}
                            onSave={(text) => update.mutate({ contentId: reviewing.id, text })}
                            onReject={() => setStatus.mutate({ contentId: reviewing.id, status: "rejected" })}
                            onRestore={() => setStatus.mutate({ contentId: reviewing.id, status: "pending" })}
                            onExport={() => exportDraft.mutate(reviewing.id)}
                            onUnschedule={() => unschedule.mutate(reviewing.id)}
                            onResolve={(outcome) => resolve.mutate({ postId: postIdOf(reviewing), outcome })}
                            onPublishNow={() => publishNow.mutate(postIdOf(reviewing))}
                            onRepublish={() => republish.mutate(postIdOf(reviewing))}
                        />
                    )}
                </SheetContent>
            </Sheet>

            <ApproveDialog
                key={pickingTimeFor?.id ?? "none"}
                item={pickingTimeFor}
                personaName={pickingTimeFor ? personaName(pickingTimeFor.personaId) : undefined}
                open={!!pickingTimeFor}
                busy={approve.isPending}
                onOpenChange={(open) => !open && setPickingTimeFor(null)}
                onConfirm={(scheduledFor) => {
                    if (!pickingTimeFor) return;
                    approve.mutate({ contentId: pickingTimeFor.id, scheduledFor }, { onSuccess: () => setPickingTimeFor(null) });
                }}
            />
        </div>
    );
}

function emptyTitle(filter: Filter, total: number) {
    if (total === 0) return "No drafts yet";
    if (filter === "pending") return "Nothing to review";
    return "No drafts here";
}

function emptyText(filter: Filter, total: number) {
    if (total === 0) return "Run research from an active persona, or create voice samples to see how a persona writes. New drafts arrive here.";
    if (filter === "pending") return "You're up to date. New research drafts will appear here for your review.";
    return "Choose another tab or persona to see more drafts.";
}
