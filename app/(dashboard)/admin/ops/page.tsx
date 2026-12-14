"use client"

import * as React from "react"
import { notFound } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useAuth } from "@/components/providers/auth-provider"
import { getOpsSummary, type OpsSummary } from "@/lib/firebase/account"
import { queryKeys } from "@/lib/query/query-keys"

/**
 * Owner-only operations overview (custom claim `admin`). Not linked from the sidebar; open /admin/ops.
 * Everyone else gets "not found". Data comes from the admin-only getOpsSummary callable.
 */
export default function OpsPage() {
    const { user } = useAuth()
    const [isAdmin, setIsAdmin] = React.useState<boolean | null>(null)

    React.useEffect(() => {
        let cancelled = false
        user?.getIdTokenResult()
            .then((token) => !cancelled && setIsAdmin(token.claims.admin === true))
            .catch(() => !cancelled && setIsAdmin(false))
        return () => { cancelled = true }
    }, [user])

    const { data, isFetching, error, refetch } = useQuery({
        queryKey: queryKeys.ops.summary(),
        queryFn: getOpsSummary,
        enabled: isAdmin === true,
        refetchInterval: 5 * 60 * 1000,
    })

    if (isAdmin === false) notFound()
    if (isAdmin === null) return null

    return (
        <div className="mx-auto max-w-6xl space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground">Operations</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        All workspaces. {data ? `Updated ${new Date(data.generatedAt).toLocaleTimeString()}.` : "Loading…"}
                        {data?.truncated && " Some lists hit their read limit, so totals may be low."}
                    </p>
                </div>
                <Button variant="outline" className="h-10" onClick={() => refetch()} disabled={isFetching}>
                    <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} aria-hidden="true" />
                    Refresh
                </Button>
            </div>

            {error && <p role="alert" className="text-sm text-destructive">Couldn&apos;t load the summary. Try Refresh.</p>}
            {data && <Summary data={data} />}
        </div>
    )
}

function Summary({ data }: { data: OpsSummary }) {
    const failed24 = data.runs.last24h.failed ?? 0
    const runs24 = Object.values(data.runs.last24h).reduce((a, b) => a + b, 0)
    const heartbeat = data.publishing.heartbeat.minutesAgo
    return (
        <>
            <section aria-label="Key numbers" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Research runs, 24 h" value={String(runs24)} note={`${failed24} failed · ${Math.round(data.runs.failureRate24h * 100)}% failure rate`} />
                <Stat label="AI spend, 24 h" value={`$${data.spend.last24hUsd.toFixed(2)}`} note={`$${data.spend.last7dUsd.toFixed(2)} over 7 days`} />
                <Stat label="Posts needing a look" value={String(Object.values(data.publishing.problems).reduce((a, b) => a + b, 0))} note={`${data.publishing.problems24h} in the last 24 h`} />
                <Stat
                    label="Publisher"
                    value={heartbeat === null ? "Never ran" : heartbeat <= 15 ? "Running" : "Late"}
                    note={heartbeat === null ? "No sweep has finished yet" : `Last sweep ${heartbeat} min ago · ${data.credits.stuckReservations} stuck credit holds`}
                />
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
                <Table
                    title="AI spend by day"
                    columns={["Day", "Calls", "Errors", "Cost"]}
                    rows={data.spend.byDay.map((d) => [d.day, String(d.calls), String(d.errors), `$${d.usd.toFixed(2)}`])}
                    empty="No AI calls in the last 7 days."
                />
                <Table
                    title="AI spend by feature, 7 days"
                    columns={["Feature", "Calls", "Cost"]}
                    rows={data.spend.byFeature7d.map((f) => [f.feature, String(f.calls), `$${f.usd.toFixed(2)}`])}
                    empty="No AI calls in the last 7 days."
                />
            </div>

            <Table
                title="Recent failed or partial runs"
                columns={["When", "Status", "Persona", "Workspace", "Reason"]}
                rows={data.runs.recentFailures.map((r) => [new Date(r.at).toLocaleString(), r.status, r.personaName ?? "–", r.workspaceId, r.reason ?? "–"])}
                empty="No failed runs in the last 7 days."
            />
            <Table
                title="Posts that failed, were missed or need a check"
                columns={["Updated", "Status", "Post", "Error"]}
                rows={data.publishing.recent.map((p) => [new Date(p.at).toLocaleString(), p.status, p.id, p.error ?? "–"])}
                empty="No publishing problems."
            />
        </>
    )
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
    return (
        <Card className="rounded-xl border border-border p-4 shadow-none">
            <p className="text-[13px] text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
            <p className="mt-1 text-[12px] text-muted-foreground">{note}</p>
        </Card>
    )
}

function Table({ title, columns, rows, empty }: { title: string; columns: string[]; rows: string[][]; empty: string }) {
    const id = React.useId()
    return (
        <section aria-labelledby={id}>
            <h2 id={id} className="mb-2 text-base font-semibold text-foreground">{title}</h2>
            <Card className="overflow-x-auto rounded-xl border border-border shadow-none">
                {rows.length === 0 ? (
                    <p className="p-4 text-sm text-muted-foreground">{empty}</p>
                ) : (
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-border text-[12px] text-muted-foreground">
                            <tr>{columns.map((c) => <th key={c} scope="col" className="px-4 py-2 font-medium">{c}</th>)}</tr>
                        </thead>
                        <tbody>
                            {rows.map((row, i) => (
                                <tr key={i} className="border-b border-border last:border-0">
                                    {row.map((cell, j) => <td key={j} className="px-4 py-2 align-top text-foreground">{cell}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Card>
        </section>
    )
}
