"use client"

import { Suspense, useMemo, useState } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { useRouter } from "@/lib/use-router"
import Link from "next/link"
import { AlertTriangle, Bot, Calendar as CalendarIcon, CheckCircle2, Clock, FileText, Grid, LayoutGrid, List, Pencil, Plus, Search, SlidersHorizontal, Type, X } from "lucide-react"
import { isAutopilotPost, statusMetaFor, statusPillClass } from "@/lib/posts/status"
import { postBucket, relevantDate, type PostBucket } from "@/lib/posts/counts"
import { stashPostForEditor } from "@/lib/posts/open-in-editor"
import { postLabel } from "@/lib/posts/labels"
import { viewerTimeZone } from "@/lib/calendar/dates"
import { PublishingHealthBanner } from "@/components/features/publishing/PublishingHealthBanner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Routes } from "@/lib/routes"
import { PostCard } from "@/components/features/dashboard/PostCard"
import { useAuth } from "@/components/providers/auth-provider"
import { usePosts } from "@/lib/query/hooks/use-posts"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { SmartImage } from "@/components/ui/smart-image"
import type { Post } from "@/types"

export default function PostsPage() {
    // useSearchParams needs a Suspense boundary during the production build.
    return (
        <Suspense fallback={null}>
            <PostsPageContent />
        </Suspense>
    )
}

type Tab = "all" | PostBucket
const TABS: { value: Tab; label: string; icon: typeof LayoutGrid; empty: string }[] = [
    { value: "all", label: "All", icon: LayoutGrid, empty: "No posts yet" },
    { value: "drafts", label: "Drafts", icon: FileText, empty: "No drafts" },
    { value: "scheduled", label: "Scheduled", icon: Clock, empty: "Nothing scheduled" },
    { value: "published", label: "Published", icon: CheckCircle2, empty: "Nothing published yet" },
    { value: "attention", label: "Needs attention", icon: AlertTriangle, empty: "Nothing needs your attention" },
]
type MediaFilter = "all" | "image" | "text"
type SortOrder = "newest" | "oldest"

/** Sort by the date that matters for the post's state (scheduled, published or created). */
const sortKey = (post: Post) => relevantDate(post).ms ?? 0

function PostsPageContent() {
    const searchParams = useSearchParams()
    const router = useRouter()
    const pathname = usePathname()
    const requestedTab = searchParams.get("tab")
    const tab: Tab = TABS.some((item) => item.value === requestedTab) ? (requestedTab as Tab) : "all"
    const { user } = useAuth()
    const { data: posts = [], isLoading } = usePosts(user?.uid)
    const [searchQuery, setSearchQuery] = useState("")
    const [viewMode, setViewMode] = useState<"grid" | "list">("grid")
    const [sortOrder, setSortOrder] = useState<SortOrder>("newest")
    const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all")

    // One bucket per post (lib/posts/counts.ts), shared with Overview, so the numbers agree everywhere.
    const buckets = useMemo(() => new Map(posts.map((post) => [post.id, postBucket(post)])), [posts])
    const counts = useMemo(() => {
        const result: Record<Tab, number> = { all: posts.length, drafts: 0, scheduled: 0, published: 0, attention: 0 }
        for (const bucket of buckets.values()) result[bucket] += 1
        return result
    }, [posts.length, buckets])

    const visible = useMemo(() => {
        const query = searchQuery.trim().toLowerCase()
        return posts
            .filter((post) => tab === "all" || buckets.get(post.id) === tab)
            .filter((post) => !query || post.content?.toLowerCase().includes(query) || post.topic?.toLowerCase().includes(query))
            .filter((post) => mediaFilter === "all" || (mediaFilter === "image" ? !!post.imageUrl : !post.imageUrl))
            .sort((a, b) => (sortOrder === "newest" ? sortKey(b) - sortKey(a) : sortKey(a) - sortKey(b)))
    }, [posts, tab, buckets, searchQuery, mediaFilter, sortOrder])

    const filtersActive = mediaFilter !== "all" || sortOrder !== "newest"
    const setTab = (value: Tab) => {
        const params = new URLSearchParams(searchParams.toString())
        if (value === "all") params.delete("tab")
        else params.set("tab", value)
        const query = params.toString()
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    }
    const clearFilters = () => {
        setMediaFilter("all")
        setSortOrder("newest")
    }
    const current = TABS.find((item) => item.value === tab)!
    const onTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        const index = TABS.findIndex((item) => item.value === tab)
        const next = event.key === "ArrowRight" ? (index + 1) % TABS.length
            : event.key === "ArrowLeft" ? (index - 1 + TABS.length) % TABS.length
                : event.key === "Home" ? 0
                    : event.key === "End" ? TABS.length - 1
                        : -1
        if (next < 0) return
        event.preventDefault()
        setTab(TABS[next].value)
        document.getElementById(`posts-tab-${TABS[next].value}`)?.focus()
    }

    if (isLoading) {
        return (
            <div className="mx-auto w-full max-w-[1440px] space-y-6 pb-6">
                <Skeleton className="h-10 w-48" />
                <Skeleton className="h-12 w-full rounded-xl" />
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                    {[1, 2, 3].map((i) => <Skeleton key={i} className="h-64 rounded-xl" />)}
                </div>
            </div>
        )
    }

    return (
        <div className="mx-auto w-full max-w-[1440px] space-y-5 pb-6 text-foreground">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                <div>
                    <h1 className="text-[26px] font-semibold tracking-[-0.04em] text-foreground md:text-[30px]">Posts</h1>
                    <p className="mt-1 text-sm text-muted-foreground">Every post you&apos;ve written: drafts, scheduled, published and anything that needs a decision.</p>
                </div>
                <Button asChild className="h-10 self-start rounded-lg px-4 text-sm font-semibold md:self-auto">
                    <Link href={Routes.CREATE_POST}><Plus className="mr-2 h-4 w-4" />Create post</Link>
                </Button>
            </div>

            <PublishingHealthBanner userId={user?.uid} />

            {/* APG tabs: one tab stop; Left/Right/Home/End move between tabs and select them (automatic activation). */}
            <div role="tablist" aria-label="Post status" onKeyDown={onTabKeyDown} className="flex w-full max-w-full flex-wrap gap-1 rounded-xl border border-border bg-card p-1 sm:w-fit">
                {TABS.map(({ value, label, icon: Icon }) => {
                    const selected = tab === value
                    return (
                        <button
                            key={value}
                            id={`posts-tab-${value}`}
                            role="tab"
                            type="button"
                            aria-selected={selected}
                            aria-controls="posts-panel"
                            tabIndex={selected ? 0 : -1}
                            onClick={() => setTab(value)}
                            className={cn(
                                "flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm",
                                selected ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                                value === "attention" && counts.attention > 0 && !selected && "text-orange-800 dark:text-orange-200",
                            )}
                        >
                            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            {label}
                            <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", selected ? "bg-primary-foreground/20" : "bg-muted")}>{counts[value]}</span>
                        </button>
                    )
                })}
            </div>

            <div className="flex flex-col items-stretch justify-between gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-96">
                    <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input
                        type="search"
                        aria-label="Search posts by text"
                        placeholder="Search post text…"
                        className="h-10 rounded-lg pl-10"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>

                <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto">
                    {filtersActive && (
                        <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 pl-2.5 pr-1 text-xs font-medium text-foreground">
                            {[mediaFilter === "image" ? "With image" : mediaFilter === "text" ? "Text only" : null, sortOrder === "oldest" ? "Oldest first" : null].filter(Boolean).join(" · ")}
                            <button type="button" onClick={clearFilters} aria-label="Clear filters" className="rounded p-1 hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="h-3.5 w-3.5" /></button>
                        </span>
                    )}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" className="h-10 rounded-lg px-3 text-sm">
                                <SlidersHorizontal className="mr-2 h-4 w-4" />Filter &amp; sort
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 border-border bg-popover text-popover-foreground">
                            <DropdownMenuLabel>Show</DropdownMenuLabel>
                            <DropdownMenuRadioGroup value={mediaFilter} onValueChange={(value) => setMediaFilter(value as MediaFilter)}>
                                <DropdownMenuRadioItem value="all">All posts</DropdownMenuRadioItem>
                                <DropdownMenuRadioItem value="image">With an image</DropdownMenuRadioItem>
                                <DropdownMenuRadioItem value="text">Text only</DropdownMenuRadioItem>
                            </DropdownMenuRadioGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel>Sort by date</DropdownMenuLabel>
                            <DropdownMenuRadioGroup value={sortOrder} onValueChange={(value) => setSortOrder(value as SortOrder)}>
                                <DropdownMenuRadioItem value="newest">Newest first</DropdownMenuRadioItem>
                                <DropdownMenuRadioItem value="oldest">Oldest first</DropdownMenuRadioItem>
                            </DropdownMenuRadioGroup>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <div className="flex h-10 gap-1 rounded-lg border border-border bg-background p-1" role="group" aria-label="Layout">
                        <Button variant="ghost" size="icon" aria-label="Grid view" aria-pressed={viewMode === "grid"} className={cn("h-8 w-8 rounded-md", viewMode === "grid" ? "bg-primary text-primary-foreground hover:bg-primary/90" : "text-muted-foreground hover:text-foreground")} onClick={() => setViewMode("grid")}>
                            <Grid className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label="List view" aria-pressed={viewMode === "list"} className={cn("h-8 w-8 rounded-md", viewMode === "list" ? "bg-primary text-primary-foreground hover:bg-primary/90" : "text-muted-foreground hover:text-foreground")} onClick={() => setViewMode("list")}>
                            <List className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>

            <div role="tabpanel" id="posts-panel" aria-labelledby={`posts-tab-${tab}`}>
                <p className="mb-3 text-xs text-muted-foreground" aria-live="polite">
                    {visible.length} {visible.length === 1 ? "post" : "posts"}{searchQuery.trim() ? ` matching “${searchQuery.trim()}”` : ""}{tab === "attention" && counts.attention > 0 ? " · failed, missed, overdue, retrying or waiting for your check" : ""}
                </p>
                <PostDisplay posts={visible} viewMode={viewMode} empty={searchQuery.trim() || filtersActive ? "No posts match" : current.empty} filtered={!!searchQuery.trim() || filtersActive} onClear={() => { setSearchQuery(""); clearFilters() }} />
            </div>
        </div>
    )
}

function PostDisplay({ posts, viewMode, empty, filtered, onClear }: { posts: Post[]; viewMode: "grid" | "list"; empty: string; filtered: boolean; onClear: () => void }) {
    const router = useRouter()

    if (posts.length === 0) {
        return (
            <Card className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card p-8 text-center shadow-none">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground">
                    <CalendarIcon className="h-5 w-5" />
                </div>
                <h2 className="mb-1 text-sm font-semibold text-foreground">{empty}</h2>
                <p className="mb-5 max-w-sm text-xs leading-5 text-muted-foreground">
                    {filtered ? "Try other words, or clear the search and filters." : "Write a post and it will show up here."}
                </p>
                {filtered ? (
                    <Button variant="outline" onClick={onClear} className="h-9 rounded-lg px-3 text-xs font-semibold">Clear search and filters</Button>
                ) : (
                    <Button asChild variant="outline" className="h-9 rounded-lg px-3 text-xs font-semibold"><Link href={Routes.CREATE_POST}>Create post</Link></Button>
                )}
            </Card>
        )
    }

    if (viewMode === "grid") {
        return (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {posts.map((post) => <PostCard key={post.id} post={post} />)}
            </div>
        )
    }

    const timeZone = viewerTimeZone()
    return (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {posts.map((post) => {
                const status = statusMetaFor(post)
                const when = relevantDate(post)
                // Same rule as the card menu: the publisher owns these.
                const editable = !["PUBLISHING", "PUBLISHED", "RECONCILIATION_REQUIRED"].includes(String(post.status).toUpperCase())
                return (
                    <li key={post.id} className="flex items-center gap-4 p-4">
                        {post.imageUrl ? (
                            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-border">
                                <SmartImage src={post.imageUrl} alt="" className="h-full w-full object-cover" />
                            </div>
                        ) : (
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground" aria-hidden="true">
                                <Type className="h-5 w-5" />
                            </div>
                        )}
                        <div className="min-w-0 flex-1">
                            <p className="line-clamp-1 text-sm font-medium text-foreground">{post.content || "No post text"}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${statusPillClass(status.tone)}`}>{status.label}</span>
                                {when.ms !== undefined && (
                                    <span className="inline-flex items-center gap-1">
                                        <Clock className="h-3 w-3" aria-hidden="true" />
                                        {when.label} {new Date(when.ms).toLocaleString(undefined, when.withTime ? { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" } : { month: "short", day: "numeric", year: "numeric" })}
                                        {when.withTime && ` · ${timeZone}`}
                                    </span>
                                )}
                                {isAutopilotPost(post) && <span className="inline-flex items-center gap-1"><Bot className="h-3 w-3" aria-hidden="true" />Autopilot</span>}
                            </div>
                        </div>
                        {editable && (
                            <Button variant="outline" size="sm" className="h-8 shrink-0 rounded-lg px-3 text-xs" onClick={() => { stashPostForEditor(post); router.push(Routes.CREATE_POST) }}>
                                <Pencil className="mr-1.5 h-3.5 w-3.5" />Edit<span className="sr-only"> post: {postLabel(post)}</span>
                            </Button>
                        )}
                    </li>
                )
            })}
        </ul>
    )
}
