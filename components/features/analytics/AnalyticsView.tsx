"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, ExternalLink, Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/providers/auth-provider";
import { usePosts } from "@/lib/query/hooks/use-posts";
import { dailyActivity, engagementTotals, postEngagement, publishedAtMs, publishedInLast } from "@/lib/posts/counts";
import { Routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { ChartDataTable } from "@/components/shared/ChartDataTable";

const PERIODS = [7, 30, 90] as const;
type Period = (typeof PERIODS)[number];
// SVG attributes can't read CSS variables reliably: brand colour is fixed, neutrals follow the text colour.
const BRAND = "#4a9b8b";
const number = new Intl.NumberFormat("en-US");
const tooltipStyle = { background: "var(--popover)", color: "var(--popover-foreground)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 12 };
const show = (value: number | null) => (value === null ? "—" : number.format(value));

export function AnalyticsView() {
    const { user } = useAuth();
    const { data: posts = [], isLoading } = usePosts(user?.uid);
    const [period, setPeriod] = useState<Period>(30);

    const days = useMemo(() => dailyActivity(posts, period), [posts, period]);
    const published = useMemo(() => publishedInLast(posts, period), [posts, period]);
    const totals = useMemo(() => engagementTotals(published), [published]);
    const rows = useMemo(() => published
        .map((post) => ({ post, metrics: postEngagement(post), at: publishedAtMs(post) ?? 0 }))
        // Best first; posts without reported numbers go last, newest first among them.
        .sort((a, b) => (b.metrics.interactions ?? -1) - (a.metrics.interactions ?? -1) || b.at - a.at), [published]);
    const range = `${days[0]?.label} – ${days[days.length - 1]?.label}`;
    const anyReported = rows.some(({ metrics }) => metrics.interactions !== null || metrics.views !== null);

    return (
        <div className="mx-auto w-full max-w-[1440px] space-y-6 pb-5 text-foreground md:space-y-7">
            <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-[26px] font-semibold tracking-[-0.035em] text-foreground md:text-[30px]">Analytics</h1>
                    <p className="mt-1 max-w-[65ch] text-sm text-muted-foreground">What you published and how it did. Engagement only includes numbers LinkedIn has reported; “—” means not reported yet, not zero.</p>
                </div>
                <div role="group" aria-label="Reporting period" className="flex w-fit gap-1 rounded-lg border border-border bg-card p-1">
                    {PERIODS.map((value) => (
                        <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}
                            className={cn("h-8 rounded-md px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", period === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                            Last {value} days
                        </button>
                    ))}
                </div>
            </section>

            <p className="text-xs font-medium text-muted-foreground">Showing {range} · {period} days ending today</p>

            <section aria-label="Totals for this period" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Metric title="Posts published" value={number.format(published.length)} note={`In the last ${period} days`} loading={isLoading} />
                <Metric title="Views" value={totals.views === null ? "Not reported" : number.format(totals.views)} note="On posts published in this period" loading={isLoading} />
                <Metric title="Interactions" value={totals.interactions === null ? "Not reported" : number.format(totals.interactions)} note="Likes + comments + shares" loading={isLoading} />
                <Metric title="Engagement rate" value={totals.rate === null ? "Not reported" : `${totals.rate.toFixed(1)}%`} note="Interactions per view" loading={isLoading} />
            </section>

            {isLoading ? (
                <Skeleton className="h-[320px] w-full rounded-xl" />
            ) : published.length === 0 ? (
                <Card className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-5 text-center shadow-none">
                    <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><BarChart3 className="h-5 w-5" /></span>
                    <h2 className="text-sm font-semibold text-foreground">Nothing published in the last {period} days</h2>
                    <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">{period < 90 ? "Try a longer period, or publish a post to start building history." : "Publish a post to start building your history."}</p>
                    <Button asChild className="mt-3 h-9 rounded-lg px-3 text-xs"><Link href={Routes.CREATE_POST}><Plus className="mr-2 h-4 w-4" />Create post</Link></Button>
                </Card>
            ) : (
                <>
                    <div className="grid gap-4 xl:grid-cols-2">
                        <ChartCard title="Posts published per day" description={`Number of posts · ${range}`}
                            summary={`${published.length} posts published in the last ${period} days.`}
                            table={{ columns: ["Day", "Posts published"], rows: days.map((day) => [day.label, day.posts]) }}>
                            <BarChart accessibilityLayer={false} data={days} margin={{ top: 10, right: 8, bottom: 0, left: -18 }}>
                                <CartesianGrid stroke="currentColor" strokeOpacity={0.15} vertical={false} />
                                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "currentColor", fontSize: 11 }} dy={6} interval="preserveStartEnd" minTickGap={16} />
                                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "currentColor", fontSize: 11 }} />
                                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "currentColor", fillOpacity: 0.06 }} />
                                <Bar dataKey="posts" name="Posts published" fill={BRAND} radius={[4, 4, 0, 0]} maxBarSize={28} />
                            </BarChart>
                        </ChartCard>
                        <ChartCard title="Interactions per day" description={anyReported ? `Likes + comments + shares on posts published that day · ${range}` : "No engagement reported for these posts yet, so this chart stays at zero."}
                            summary={totals.interactions === null ? "No interactions reported yet." : `${totals.interactions} interactions in the last ${period} days.`}
                            table={{ columns: ["Day", "Interactions"], rows: days.map((day) => [day.label, day.interactions]) }}>
                            <LineChart accessibilityLayer={false} data={days} margin={{ top: 10, right: 8, bottom: 0, left: -18 }}>
                                <CartesianGrid stroke="currentColor" strokeOpacity={0.15} vertical={false} />
                                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "currentColor", fontSize: 11 }} dy={6} interval="preserveStartEnd" minTickGap={16} />
                                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "currentColor", fontSize: 11 }} />
                                <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: "currentColor", strokeOpacity: 0.3, strokeDasharray: "3 3" }} />
                                <Line type="monotone" dataKey="interactions" name="Interactions" stroke={BRAND} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                            </LineChart>
                        </ChartCard>
                    </div>

                    <Card className="overflow-hidden rounded-xl border border-border bg-card shadow-none">
                        <div className="border-b border-border px-4 py-3.5 md:px-5">
                            <h2 className="text-sm font-semibold text-foreground">Which posts did well?</h2>
                            <p className="mt-1 text-xs text-muted-foreground">Posts published in this period, most interactions first. “—” means LinkedIn hasn&apos;t reported that number for the post.</p>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[640px] text-left text-sm">
                                <caption className="sr-only">Engagement per post published in the last {period} days</caption>
                                <thead className="text-xs text-muted-foreground">
                                    <tr className="border-b border-border">
                                        <th scope="col" className="px-4 py-2.5 font-medium md:px-5">Post</th>
                                        <th scope="col" className="px-3 py-2.5 font-medium">Published</th>
                                        <th scope="col" className="px-3 py-2.5 text-right font-medium">Views</th>
                                        <th scope="col" className="px-3 py-2.5 text-right font-medium">Likes</th>
                                        <th scope="col" className="px-3 py-2.5 text-right font-medium">Comments</th>
                                        <th scope="col" className="px-3 py-2.5 text-right font-medium">Shares</th>
                                        <th scope="col" className="px-4 py-2.5 text-right font-medium md:px-5">Interactions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {rows.map(({ post, metrics, at }) => (
                                        <tr key={post.id}>
                                            <td className="max-w-[320px] px-4 py-3 md:px-5">
                                                <p className="line-clamp-2 text-foreground">{post.content || "No post text"}</p>
                                                {post.publishedUrl && <a href={post.publishedUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">View on LinkedIn<ExternalLink className="h-3 w-3" /></a>}
                                            </td>
                                            <td className="whitespace-nowrap px-3 py-3 text-xs text-muted-foreground">{at ? new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—"}</td>
                                            <td className="px-3 py-3 text-right tabular-nums">{show(metrics.views)}</td>
                                            <td className="px-3 py-3 text-right tabular-nums">{show(metrics.likes)}</td>
                                            <td className="px-3 py-3 text-right tabular-nums">{show(metrics.comments)}</td>
                                            <td className="px-3 py-3 text-right tabular-nums">{show(metrics.shares)}</td>
                                            <td className="px-4 py-3 text-right font-semibold tabular-nums md:px-5">{show(metrics.interactions)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                </>
            )}
        </div>
    );
}

function Metric({ title, value, note, loading }: { title: string; value: string; note: string; loading: boolean }) {
    return (
        <Card className="rounded-xl border border-border bg-card p-4 shadow-none">
            <p className="text-xs font-medium text-muted-foreground">{title}</p>
            {loading ? <Skeleton className="mt-2 h-7 w-20 rounded-md" /> : <p className="mt-1.5 text-xl font-semibold tracking-[-0.03em] text-foreground">{value}</p>}
            {loading ? <Skeleton className="mt-2 h-3 w-28 rounded" /> : <p className="mt-1 truncate text-[11px] text-muted-foreground">{note}</p>}
        </Card>
    );
}

function ChartCard({ title, description, summary, table, children }: {
    title: string;
    description: string;
    /** One-sentence takeaway, part of the chart's accessible name. */
    summary: string;
    /** Every value, reachable without hovering (ChartDataTable). */
    table: { columns: [string, ...string[]]; rows: Array<Array<string | number>> };
    children: React.ReactElement;
}) {
    return (
        <Card className="overflow-hidden rounded-xl border border-border bg-card shadow-none">
            <div className="border-b border-border px-4 py-3.5 md:px-5">
                <h2 className="text-sm font-semibold text-foreground">{title}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{description}</p>
            </div>
            <div className="p-4 md:p-5">
                <div className="h-[260px] w-full text-muted-foreground" role="img" aria-label={`Chart: ${title}. ${summary}`}>
                    <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
                </div>
                <ChartDataTable caption={`${title}. ${description}`} columns={table.columns} rows={table.rows} />
            </div>
        </Card>
    );
}
