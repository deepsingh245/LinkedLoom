"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/use-router";
import { format } from "date-fns";
import type { DayButton } from "react-day-picker";
import { ArrowRight, Bot, CalendarClock, Clock3, FileText, Pencil, Plus } from "lucide-react";
import { isAutopilotPost, normalizeStatus, statusMetaFor, statusPillClass, toMs } from "@/lib/posts/status";
import { dayKey, parseDayKey, viewerTimeZone } from "@/lib/calendar/dates";
import { summarizePosts } from "@/lib/posts/counts";
import { PublishingHealthBanner } from "@/components/features/publishing/PublishingHealthBanner";
import { Post } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar, CalendarDayButton } from "@/components/ui/calendar";
import { EditPostDialog } from "@/components/features/dashboard/EditPostDialog";
import { useAuth } from "@/components/providers/auth-provider";
import { useScheduledPosts } from "@/lib/query/hooks/use-posts";
import { Routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

// Posts the publisher already owns can't be edited here.
const canEdit = (post: Post) => !["PUBLISHING", "PUBLISHED", "RECONCILIATION_REQUIRED"].includes(normalizeStatus(post.status));
const startOfToday = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
};
/** Browsing starts well before today so past and missed posts stay findable. */
const EARLIEST_MONTH = new Date(2020, 0, 1);
const LATEST_MONTH = new Date(new Date().getFullYear() + 3, 11, 1);

export default function CalendarPage() {
    // Reads ?date=yyyy-mm-dd (links from Overview); useSearchParams needs a Suspense boundary at build time.
    return (
        <Suspense fallback={null}>
            <CalendarPageContent />
        </Suspense>
    );
}

function CalendarPageContent() {
    const { user } = useAuth();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { data: scheduledPosts = [], isLoading } = useScheduledPosts(user?.uid);
    const timeZone = viewerTimeZone();

    const requestedDay = parseDayKey(searchParams.get("date"));
    const [pickedDay, setPickedDay] = useState<Date | null>(null);
    const selected = pickedDay ?? requestedDay ?? startOfToday();
    const [month, setMonth] = useState<Date>(selected);
    const [lastRequested, setLastRequested] = useState(searchParams.get("date"));
    // A new ?date= link (e.g. from Overview) moves the selection and the visible month.
    if (searchParams.get("date") !== lastRequested) {
        setLastRequested(searchParams.get("date"));
        setPickedDay(null);
        if (requestedDay) setMonth(requestedDay);
    }
    const [selectedPost, setSelectedPost] = useState<Post | null>(null);
    const [showEdit, setShowEdit] = useState(false);

    // Group posts by local calendar day once (time-zone safe: dayKey uses the viewer's zone).
    const byDay = useMemo(() => {
        const map = new Map<string, Post[]>();
        for (const post of scheduledPosts) {
            const ms = toMs(post.scheduledFor);
            if (ms === undefined) continue;
            const key = dayKey(ms);
            map.set(key, [...(map.get(key) ?? []), post]);
        }
        for (const list of map.values()) list.sort((a, b) => (toMs(a.scheduledFor) ?? 0) - (toMs(b.scheduledFor) ?? 0));
        return map;
    }, [scheduledPosts]);
    const bookedDays = useMemo(() => [...byDay.keys()].map((key) => parseDayKey(key)!).filter(Boolean), [byDay]);
    const selectedKey = dayKey(selected);
    const selectedPosts = byDay.get(selectedKey) ?? [];
    // Posts still ahead (queued, not missed), soonest first — same rule as Overview.
    const upcoming = useMemo(() => summarizePosts(scheduledPosts).upcoming, [scheduledPosts]);
    const nextPost = upcoming[0];
    const nextDay = nextPost ? new Date(toMs(nextPost.scheduledFor)!) : null;
    const isPastDay = selected < startOfToday();

    const selectDay = (day: Date | undefined) => {
        if (!day) return;
        setPickedDay(day);
        setMonth(day);
        const params = new URLSearchParams(searchParams.toString());
        params.set("date", dayKey(day));
        setLastRequested(params.get("date"));
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    };

    if (isLoading) {
        return (
            <div className="mx-auto w-full max-w-[1440px] space-y-6">
                <Skeleton className="h-16 w-2/3 rounded-xl" />
                <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]"><Skeleton className="h-[470px] rounded-xl" /><Skeleton className="h-[470px] rounded-xl" /></div>
            </div>
        );
    }

    const createHref = isPastDay ? Routes.CREATE_POST : `${Routes.CREATE_POST}?date=${selectedKey}`;
    const createLabel = isPastDay ? "Create post" : `Create post for ${format(selected, "MMM d")}`;
    const shortDate = (day: Date) => format(day, "EEE, MMM d");

    return (
        <div className="mx-auto w-full max-w-[1440px] space-y-6 pb-5 text-foreground md:space-y-7">
            <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-[26px] font-semibold tracking-[-0.035em] text-foreground md:text-[30px]">Calendar</h1>
                    <p className="mt-1 text-sm text-muted-foreground">Your scheduled posts by day. Times are shown in {timeZone}.</p>
                </div>
                <Button asChild className="h-10 self-start rounded-lg px-4 text-sm font-semibold sm:self-auto">
                    <Link href={createHref}><Plus className="mr-2 h-4 w-4" />{createLabel}</Link>
                </Button>
            </section>

            <PublishingHealthBanner userId={user?.uid} />

            <section aria-label="Schedule summary" className="grid gap-3 sm:grid-cols-2">
                <Card className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-none">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><CalendarClock className="h-4 w-4" /></span>
                    <div><p className="text-xs font-medium text-muted-foreground">Scheduled ahead</p><p className="mt-0.5 text-lg font-semibold leading-none text-foreground">{upcoming.length}</p></div>
                </Card>
                <Card className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-none">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><Clock3 className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-muted-foreground">Next scheduled post</p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-foreground">{nextDay ? `${format(nextDay, "EEE, MMM d 'at' h:mm a")} · ${timeZone}` : "Nothing scheduled yet"}</p>
                    </div>
                    {nextDay && dayKey(nextDay) !== selectedKey && (
                        <Button variant="outline" size="sm" onClick={() => selectDay(nextDay)} className="h-8 shrink-0 rounded-lg px-3 text-xs">Go to {format(nextDay, "MMM d")}</Button>
                    )}
                </Card>
            </section>

            <section className="grid items-start gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
                <Card className="overflow-hidden rounded-xl border border-border bg-card shadow-none">
                    <div className="border-b border-border px-4 py-3.5">
                        <h2 id="calendar-heading" className="text-sm font-semibold text-foreground">Pick a day</h2>
                        <p id="calendar-help" className="mt-1 text-xs text-muted-foreground">Arrow keys move between days, Enter picks one, Page Up and Page Down change the month.</p>
                    </div>
                    <CardContent className="p-3 md:p-4">
                        <Calendar
                            mode="single"
                            required
                            selected={selected}
                            onSelect={selectDay}
                            month={month}
                            onMonthChange={setMonth}
                            startMonth={EARLIEST_MONTH}
                            endMonth={LATEST_MONTH}
                            className="w-full border-0 bg-card p-0 text-foreground [--cell-size:2.5rem]"
                            modifiers={{ booked: bookedDays }}
                            components={{ DayButton: BookedDayButton }}
                            aria-labelledby="calendar-heading"
                            aria-describedby="calendar-help"
                            labels={{
                                labelDayButton: (day, modifiers) => {
                                    const count = byDay.get(dayKey(day))?.length ?? 0;
                                    return [
                                        format(day, "EEEE, MMMM d, yyyy"),
                                        modifiers.today ? "today" : null,
                                        modifiers.selected ? "selected" : null,
                                        count ? `${count} scheduled post${count === 1 ? "" : "s"}` : null,
                                    ].filter(Boolean).join(", ");
                                },
                            }}
                        />
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border px-1 pt-3 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />Has scheduled posts</span>
                            <span className="inline-flex items-center gap-2"><span className="h-4 w-4 rounded-md bg-primary" aria-hidden="true" />Selected day</span>
                            <span className="inline-flex items-center gap-2"><span className="h-4 w-4 rounded-md bg-accent" aria-hidden="true" />Today</span>
                        </div>
                    </CardContent>
                </Card>

                <Card className="overflow-hidden rounded-xl border border-border bg-card shadow-none">
                    <div className="border-b border-border px-4 py-3.5 md:px-5">
                        <h2 className="text-sm font-semibold text-foreground">{format(selected, "EEEE, MMMM d, yyyy")}</h2>
                        <p className="mt-1 text-xs text-muted-foreground">{selectedPosts.length} post{selectedPosts.length === 1 ? "" : "s"} on this day · times in {timeZone}</p>
                    </div>
                    <CardContent className="min-h-[320px] p-4 md:p-5">
                        {selectedPosts.length === 0 ? (
                            <div className="flex min-h-[280px] flex-col items-center justify-center rounded-lg border border-dashed border-border px-5 text-center">
                                <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground"><Clock3 className="h-5 w-5" /></span>
                                <p className="text-sm font-semibold text-foreground">Nothing scheduled on {shortDate(selected)}</p>
                                {nextPost && nextDay ? (
                                    <>
                                        <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                                            Your next scheduled post is on {format(nextDay, "EEEE, MMMM d 'at' h:mm a")}.
                                        </p>
                                        <div className="mt-3 flex flex-wrap justify-center gap-2">
                                            <Button size="sm" onClick={() => selectDay(nextDay)} className="h-9 rounded-lg px-3 text-xs">Go to {format(nextDay, "MMM d")}<ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Button>
                                            {!isPastDay && <Button asChild variant="outline" size="sm" className="h-9 rounded-lg px-3 text-xs"><Link href={createHref}><Plus className="mr-1.5 h-3.5 w-3.5" />{createLabel}</Link></Button>}
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
                                            {isPastDay ? "This day has passed. Pick a future day to plan a post." : "You have nothing scheduled yet. Create a post for this day and pick a time."}
                                        </p>
                                        {!isPastDay && <Button asChild size="sm" className="mt-3 h-9 rounded-lg px-3 text-xs"><Link href={createHref}><Plus className="mr-1.5 h-3.5 w-3.5" />{createLabel}</Link></Button>}
                                    </>
                                )}
                            </div>
                        ) : (
                            <ol className="space-y-2">
                                {selectedPosts.map((post) => {
                                    const status = statusMetaFor(post);
                                    const when = new Date(toMs(post.scheduledFor)!);
                                    return (
                                        <li key={post.id} className="flex w-full items-start gap-3 rounded-lg border border-border bg-card p-3 md:p-4">
                                            <span className="flex h-11 min-w-16 shrink-0 flex-col items-center justify-center rounded-lg bg-muted text-foreground">
                                                <Clock3 className="mb-0.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                                                <span className="text-xs font-semibold tabular-nums">{format(when, "h:mm a")}</span>
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="line-clamp-3 block text-sm leading-relaxed text-foreground">{post.content || "No post text"}</span>
                                                <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                                    {isAutopilotPost(post)
                                                        ? <Link href={Routes.AUTOPILOT_DRAFTS} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Bot className="h-3 w-3" aria-hidden="true" />Autopilot · reschedule in the Autopilot inbox</Link>
                                                        : <span className="inline-flex items-center gap-1"><FileText className="h-3 w-3" aria-hidden="true" />Scheduled post</span>}
                                                    {post.topic && <><span aria-hidden="true">·</span><span className="truncate">{post.topic}</span></>}
                                                </span>
                                            </span>
                                            <span className="flex shrink-0 flex-col items-end gap-2">
                                                <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusPillClass(status.tone)}`}>{status.label}</span>
                                                {canEdit(post) && (
                                                    <Button type="button" size="sm" variant="outline" onClick={() => { setSelectedPost(post); setShowEdit(true); }} className="h-8 rounded-lg px-2.5 text-xs" aria-label={`Edit post scheduled at ${format(when, "h:mm a")}`}>
                                                        <Pencil className="mr-1 h-3 w-3" aria-hidden="true" />Edit
                                                    </Button>
                                                )}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ol>
                        )}
                    </CardContent>
                    {selectedPosts.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground md:px-5">
                            <span>Edit changes the text. Reschedule or unschedule a post from Posts.</span>
                            <Link href={`${Routes.SCHEDULE}?tab=scheduled`} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">Open scheduled posts<ArrowRight className="h-3 w-3" /></Link>
                        </div>
                    )}
                </Card>
            </section>

            {selectedPost && <EditPostDialog post={selectedPost} open={showEdit} onOpenChange={setShowEdit} />}
        </div>
    );
}

/** Day cell with a dot for days that have scheduled posts; the selected day is a filled square (see legend). */
function BookedDayButton(props: React.ComponentProps<typeof DayButton>) {
    const { modifiers, children } = props;
    return (
        <CalendarDayButton {...props}>
            {children}
            <span
                aria-hidden="true"
                className={cn(
                    "h-1 w-1 rounded-full",
                    modifiers.booked ? (modifiers.selected ? "bg-primary-foreground" : "bg-primary") : "bg-transparent",
                )}
            />
        </CalendarDayButton>
    );
}
