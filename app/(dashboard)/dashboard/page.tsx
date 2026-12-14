"use client";

import Link from "next/link";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ArrowRight, Bot, CalendarClock, CalendarDays, FileCheck2, PenLine, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/providers/auth-provider";
import { usePosts } from "@/lib/query/hooks/use-posts";
import { useContentItems } from "@/lib/query/hooks/use-research";
import { usePersonas } from "@/lib/query/hooks/use-autopilot";
import { dailyActivity, engagementTotals, summarizePosts } from "@/lib/posts/counts";
import { isAutopilotPost, statusMetaFor, statusPillClass } from "@/lib/posts/status";
import { realPendingCount } from "@/lib/autopilot/review";
import { dayKey, viewerTimeZone } from "@/lib/calendar/dates";
import { Routes } from "@/lib/routes";
import { ChartDataTable } from "@/components/shared/ChartDataTable";
import type { Post } from "@/types";

const AUTOPILOT_ENABLED = process.env.NEXT_PUBLIC_AUTOPILOT_ENABLED === "true";
const number = new Intl.NumberFormat("en-US");
const BRAND = "#4a9b8b";

const formatWhen = (value: Date | string) =>
    new Date(value).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function DashboardPage() {
    const { user, profile } = useAuth();
    const { data: posts = [], isLoading: postsLoading } = usePosts(user?.uid);
    // Autopilot data is only read when the feature is available.
    const { data: drafts = [], isLoading: draftsLoading } = useContentItems(AUTOPILOT_ENABLED ? user?.uid : undefined);
    const { data: personas = [], isLoading: personasLoading } = usePersonas(AUTOPILOT_ENABLED ? user?.uid : undefined);
    const loading = postsLoading || (AUTOPILOT_ENABLED && (draftsLoading || personasLoading));

    const summary = summarizePosts(posts);
    const totals = engagementTotals(posts);
    const days = dailyActivity(posts);
    const realPending = AUTOPILOT_ENABLED ? realPendingCount(drafts) : 0;
    const hasPersona = personas.some((persona) => persona.status !== "archived");
    const nextPost = summary.upcoming[0];
    const welcomeName = profile?.displayName?.split(" ")[0] || "there";
    const isEmpty = summary.total === 0 && !hasPersona && drafts.length === 0;
    const timeZone = viewerTimeZone();

    return (
        <div className="mx-auto w-full max-w-[1440px] space-y-6 pb-5 text-foreground md:space-y-7">
            <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-[26px] font-semibold tracking-[-0.035em] text-foreground md:text-[30px]">Good day, {welcomeName}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{isEmpty ? "Let's get your first LinkedIn post out." : "Here's what needs you today."}</p>
                </div>
                <Button asChild className="h-10 self-start rounded-lg px-4 text-sm font-semibold sm:self-auto">
                    <Link href={Routes.CREATE_POST} data-starter-target="create"><Plus className="mr-2 h-4 w-4" />Create post</Link>
                </Button>
            </section>

            {/* Today: the next decisions, most urgent first. */}
            <section aria-label="Today" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {loading ? (
                    Array.from({ length: 2 }).map((_, index) => <Skeleton key={index} className="h-[132px] rounded-xl" />)
                ) : isEmpty ? (
                    <>
                        <ActionCard icon={<PenLine className="h-4 w-4" />} title="Write your first post"
                            text="Write it yourself or with AI help, preview it as it will look on LinkedIn, then save, schedule or publish it."
                            href={Routes.CREATE_POST} cta="Create post" primary />
                        {AUTOPILOT_ENABLED && (
                            <ActionCard icon={<Sparkles className="h-4 w-4" />} title="Set up Autopilot"
                                text="A persona researches your topics and writes sourced drafts. You approve each one before it's scheduled."
                                href={Routes.AUTOPILOT_NEW} cta="Set up Autopilot" />
                        )}
                    </>
                ) : (
                    <>
                        {realPending > 0 && (
                            <ActionCard icon={<FileCheck2 className="h-4 w-4" />} title={`${realPending} draft${realPending === 1 ? "" : "s"} to review`}
                                text="Autopilot research drafts are waiting. Check sources, edit, and approve the ones to schedule."
                                href={Routes.AUTOPILOT_DRAFTS} cta="Review drafts" primary />
                        )}
                        {summary.attention > 0 && (
                            <ActionCard icon={<AlertTriangle className="h-4 w-4" />} tone="warning" title={`${summary.attention} post${summary.attention === 1 ? "" : "s"} need${summary.attention === 1 ? "s" : ""} attention`}
                                text="Failed, missed, overdue or waiting for your check. Decide what should happen next."
                                href={`${Routes.SCHEDULE}?tab=attention`} cta="Review posts" primary={realPending === 0} />
                        )}
                        {nextPost ? (
                            <ActionCard icon={<CalendarClock className="h-4 w-4" />} title="Next scheduled post"
                                text={nextPost.content || "No post text"}
                                meta={`${formatWhen(nextPost.scheduledFor!)} · ${timeZone}`}
                                href={`${Routes.CALENDAR}?date=${dayKey(new Date(nextPost.scheduledFor!))}`} cta={`Go to ${new Date(nextPost.scheduledFor!).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`} />
                        ) : (
                            <ActionCard icon={<CalendarDays className="h-4 w-4" />} title="Nothing scheduled"
                                text={summary.drafts > 0 ? `You have ${summary.drafts} draft${summary.drafts === 1 ? "" : "s"}. Schedule one to keep a steady rhythm.` : "Write a post and pick a time to keep a steady publishing rhythm."}
                                href={summary.drafts > 0 ? `${Routes.SCHEDULE}?tab=drafts` : Routes.CREATE_POST} cta={summary.drafts > 0 ? "Open drafts" : "Create post"} primary={realPending === 0 && summary.attention === 0} />
                        )}
                        {AUTOPILOT_ENABLED && !hasPersona && (
                            <ActionCard icon={<Sparkles className="h-4 w-4" />} title="Set up Autopilot"
                                text="Let a persona research your topics and prepare sourced drafts for your approval."
                                href={Routes.AUTOPILOT_NEW} cta="Set up Autopilot" />
                        )}
                    </>
                )}
            </section>

            {!isEmpty && (
                <Card className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-none md:p-5">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-semibold text-foreground">Upcoming</h2>
                            <p className="mt-1 text-xs text-muted-foreground">Your next scheduled posts · times in {timeZone}</p>
                        </div>
                        <Link href={Routes.CALENDAR} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">View calendar<ArrowRight className="h-3.5 w-3.5" /></Link>
                    </div>
                    {loading ? (
                        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[52px] w-full rounded-lg" />)}</div>
                    ) : summary.upcoming.length ? (
                        <ul className="divide-y divide-border">
                            {summary.upcoming.slice(0, 4).map((post) => <UpcomingRow key={post.id} post={post} />)}
                        </ul>
                    ) : (
                        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">Your queue is clear. Scheduled posts will show up here.</p>
                    )}
                </Card>
            )}

            {!isEmpty && (
                <section aria-labelledby="performance-title" className="space-y-3">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                        <div>
                            <h2 id="performance-title" className="text-sm font-semibold text-foreground">Performance</h2>
                            <p className="mt-1 text-xs text-muted-foreground">Posts in LinkedLoom. Engagement only counts what LinkedIn has reported.</p>
                        </div>
                        <Link href={Routes.ANALYTICS} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">Open analytics<ArrowRight className="h-3.5 w-3.5" /></Link>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric label="Published" value={number.format(summary.published)} note={`${summary.publishedThisWeek} in the last 7 days`} loading={loading} />
                        <Metric label="Scheduled · Drafts" value={`${summary.scheduled} · ${summary.drafts}`} note={summary.attention ? `${summary.attention} need attention` : "Nothing needs attention"} loading={loading} />
                        <Metric label="Views" value={totals.views === null ? "Not reported" : number.format(totals.views)} note={totals.views === null ? "LinkedIn hasn't reported views yet" : "Across published posts"} loading={loading} />
                        <Metric label="Engagement rate" value={totals.rate === null ? "Not reported" : `${totals.rate.toFixed(1)}%`} note={totals.rate === null ? "Needs reported views" : `${number.format(totals.interactions ?? 0)} interactions per ${number.format(totals.views ?? 0)} views`} loading={loading} />
                    </div>

                    <Card className="rounded-xl border border-border bg-card p-4 shadow-none md:p-5">
                        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                            <h3 className="text-xs font-semibold text-foreground">Published posts per day</h3>
                            <span className="text-[11px] text-muted-foreground">Last 7 days · {days[0].label} – {days[6].label}</span>
                        </div>
                        {loading ? (
                            <Skeleton className="h-[160px] w-full rounded-lg" />
                        ) : days.some((day) => day.posts > 0) ? (
                            // SVG attributes can't read CSS variables reliably: brand colour is fixed, neutrals follow the text colour.
                            <>
                            <div className="h-[160px] w-full text-muted-foreground" role="img" aria-label={`Chart: published posts per day, last 7 days. ${days.reduce((sum, day) => sum + day.posts, 0)} posts in total.`}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart accessibilityLayer={false} data={days} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
                                        <defs>
                                            <linearGradient id="overviewPosts" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor={BRAND} stopOpacity={0.3} />
                                                <stop offset="95%" stopColor={BRAND} stopOpacity={0.02} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid stroke="currentColor" strokeOpacity={0.15} vertical={false} />
                                        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "currentColor", fontSize: 11 }} dy={6} />
                                        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "currentColor", fontSize: 11 }} />
                                        <Tooltip cursor={{ stroke: "currentColor", strokeOpacity: 0.3, strokeDasharray: "3 3" }} contentStyle={{ background: "var(--popover)", color: "var(--popover-foreground)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 }} />
                                        <Area type="monotone" dataKey="posts" name="Posts published" stroke={BRAND} strokeWidth={2} fill="url(#overviewPosts)" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                            <ChartDataTable caption="Published posts per day, last 7 days" columns={["Day", "Posts published"]} rows={days.map((day) => [day.label, day.posts])} />
                            </>
                        ) : (
                            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">No posts were published in the last 7 days.</p>
                        )}
                    </Card>
                </section>
            )}
        </div>
    );
}

function ActionCard({ icon, title, text, meta, href, cta, primary, tone }: {
    icon: React.ReactNode; title: string; text: string; meta?: string; href: string; cta: string; primary?: boolean; tone?: "warning";
}) {
    return (
        <Card className={`flex flex-col justify-between gap-4 rounded-xl border p-4 shadow-none md:p-5 ${tone === "warning" ? "border-orange-500/30 bg-orange-500/5" : primary ? "border-primary/30 bg-primary/5" : "border-border bg-card"}`}>
            <div className="flex items-start gap-3">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone === "warning" ? "bg-orange-500/10 text-orange-700 dark:text-orange-300" : "bg-primary/10 text-primary"}`}>{icon}</span>
                <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-foreground">{title}</h2>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{text}</p>
                    {meta && <p className="mt-1.5 text-xs font-medium text-foreground">{meta}</p>}
                </div>
            </div>
            <Button asChild variant={primary ? "default" : "outline"} className="h-9 self-start rounded-lg px-3 text-xs font-semibold">
                <Link href={href}>{cta}<ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link>
            </Button>
        </Card>
    );
}

function Metric({ label, value, note, loading }: { label: string; value: string; note: string; loading: boolean }) {
    return (
        <Card className="rounded-xl border border-border bg-card p-4 shadow-none">
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            {loading ? <Skeleton className="mt-2 h-7 w-20 rounded-md" /> : <p className="mt-1.5 text-xl font-semibold tracking-[-0.03em] text-foreground">{value}</p>}
            {loading ? <Skeleton className="mt-2 h-3 w-28 rounded" /> : <p className="mt-1 truncate text-[11px] text-muted-foreground">{note}</p>}
        </Card>
    );
}

function UpcomingRow({ post }: { post: Post }) {
    const when = new Date(post.scheduledFor!);
    const status = statusMetaFor(post);
    return (
        <li>
            <Link href={`${Routes.CALENDAR}?date=${dayKey(when)}`} className="flex items-center gap-3 rounded-lg py-3 transition hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg bg-muted text-foreground">
                    <span className="text-[9px] font-bold uppercase leading-none">{when.toLocaleDateString("en-US", { month: "short" })}</span>
                    <span className="mt-0.5 text-xs font-semibold leading-none">{when.getDate()}</span>
                </span>
                <span className="min-w-0 flex-1">
                    <span className="line-clamp-1 block text-xs text-foreground">{post.content || "No post text"}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        {formatWhen(when)}
                        {isAutopilotPost(post) && <><span aria-hidden="true">·</span><Bot className="h-3 w-3" aria-hidden="true" />Autopilot</>}
                    </span>
                </span>
                <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusPillClass(status.tone)}`}>{status.label}</span>
            </Link>
        </li>
    );
}
