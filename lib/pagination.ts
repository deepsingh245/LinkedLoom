/** Paging maths shared by every paginated list (UI: components/ui/pagination.tsx). Pages are 1-based. */

export function pageCount(totalItems: number, pageSize: number): number {
    if (pageSize < 1) return 1;
    return Math.max(1, Math.ceil(totalItems / pageSize));
}

/** Keeps a page number valid when the list shrinks (for example after a refetch). */
export function clampPage(page: number, count: number): number {
    if (!Number.isFinite(page)) return 1;
    return Math.min(Math.max(1, Math.floor(page)), Math.max(1, count));
}

/** The slice bounds for a page: `items.slice(start, end)`; `first`/`last` are the 1-based item numbers to display. */
export function pageBounds(page: number, pageSize: number, totalItems: number) {
    const count = pageCount(totalItems, pageSize);
    const current = clampPage(page, count);
    const start = (current - 1) * pageSize;
    const end = Math.min(start + pageSize, totalItems);
    return { page: current, count, start, end, first: totalItems === 0 ? 0 : start + 1, last: end };
}

/**
 * Page numbers to show: always the first and last, the current page and `siblings` either side, with "gap" where
 * pages are skipped. A gap that would hide a single page shows that page instead.
 */
export function pageWindow(current: number, count: number, siblings = 1): Array<number | "gap"> {
    if (count <= 1) return [1];
    const wanted = new Set<number>([1, count]);
    for (let p = current - siblings; p <= current + siblings; p++) if (p >= 1 && p <= count) wanted.add(p);
    const sorted = [...wanted].sort((a, b) => a - b);
    const out: Array<number | "gap"> = [];
    for (let i = 0; i < sorted.length; i++) {
        const page = sorted[i];
        const previous = sorted[i - 1];
        if (previous !== undefined) {
            if (page - previous === 2) out.push(previous + 1);
            else if (page - previous > 2) out.push("gap");
        }
        out.push(page);
    }
    return out;
}
