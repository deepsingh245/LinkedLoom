"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { Button } from "@/components/ui/button"
import { pageBounds, pageWindow } from "@/lib/pagination"
import { cn } from "@/lib/utils"

interface PaginationProps {
    /** 1-based current page. */
    page: number
    pageSize: number
    totalItems: number
    onPageChange: (page: number) => void
    /** Names the navigation landmark and the buttons, e.g. "Recent AI requests". */
    label: string
    /** What the items are called in "Showing 1–10 of 57 requests". */
    itemName?: string
    className?: string
}

/**
 * Page controls for a long list: a range summary, Previous / Next and page numbers. Renders nothing when everything fits
 * on one page. Slice your data with `usePagination` (or `pageBounds`) and pass the same page and size here.
 */
export function Pagination({ page, pageSize, totalItems, onPageChange, label, itemName = "items", className }: PaginationProps) {
    const { page: current, count, first, last } = pageBounds(page, pageSize, totalItems)
    if (count <= 1) return null
    const go = (next: number) => onPageChange(Math.min(Math.max(1, next), count))
    return (
        <nav aria-label={`${label} pages`} className={cn("flex flex-col gap-2 pt-3 sm:flex-row sm:items-center sm:justify-between", className)}>
            <p className="text-xs text-muted-foreground" aria-live="polite">
                Showing {first}–{last} of {totalItems} {itemName}
            </p>
            <ul className="flex flex-wrap items-center gap-1">
                <li>
                    <Button type="button" variant="outline" size="sm" className="h-8 px-2.5 py-0" disabled={current === 1} onClick={() => go(current - 1)}>
                        <ChevronLeft aria-hidden="true" />
                        <span>Previous<span className="sr-only"> page</span></span>
                    </Button>
                </li>
                {pageWindow(current, count).map((entry, index) =>
                    entry === "gap" ? (
                        <li key={`gap-${index}`} aria-hidden="true" className="px-1 text-xs text-muted-foreground">…</li>
                    ) : (
                        <li key={entry}>
                            <Button
                                type="button"
                                variant={entry === current ? "default" : "outline"}
                                size="sm"
                                className="h-8 min-w-8 px-2 py-0 hover:translate-y-0"
                                aria-current={entry === current ? "page" : undefined}
                                aria-label={`Page ${entry}`}
                                onClick={() => go(entry)}
                            >
                                {entry}
                            </Button>
                        </li>
                    ),
                )}
                <li>
                    <Button type="button" variant="outline" size="sm" className="h-8 px-2.5 py-0" disabled={current === count} onClick={() => go(current + 1)}>
                        <span>Next<span className="sr-only"> page</span></span>
                        <ChevronRight aria-hidden="true" />
                    </Button>
                </li>
            </ul>
        </nav>
    )
}

/** State for a paginated list: the current page's items and the props to hand to `<Pagination>`. */
export function usePagination<T>(items: readonly T[], pageSize: number) {
    const [requested, setRequested] = React.useState(1)
    const bounds = pageBounds(requested, pageSize, items.length)
    return {
        pageItems: items.slice(bounds.start, bounds.end),
        paginationProps: { page: bounds.page, pageSize, totalItems: items.length, onPageChange: setRequested },
    }
}
