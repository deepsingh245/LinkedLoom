"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { LinkedLoomLoader } from "@/components/shared/LinkedLoomLoader";

/**
 * Global loader: a modal over the whole app (backdrop blur, loader in the centre) while a page change is in flight.
 *
 * - Link clicks are picked up automatically (one capture listener, below).
 * - `router.push/replace` calls are covered by `useRouter` from `@/lib/use-router` (import that, not next/navigation's).
 * - Anything else slow can call `showGlobalLoader("some-key")` and `hideGlobalLoader("some-key")`.
 *
 * It appears after SHOW_DELAY_MS, so quick (prefetched) page changes don't flash it, and it clears itself
 * when the pathname changes, or after SAFETY_TIMEOUT_MS so a cancelled navigation can never leave it stuck.
 */
const SHOW_DELAY_MS = 120;
const SAFETY_TIMEOUT_MS = 10_000;
const PREVIEW_MS = process.env.NODE_ENV === "production" ? 0 : 8_000;

const active = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};

export function showGlobalLoader(key = "manual", timeoutMs = SAFETY_TIMEOUT_MS) {
    if (active.has(key)) clearTimeout(active.get(key));
    active.set(key, setTimeout(() => hideGlobalLoader(key), timeoutMs));
    emit();
}

export function hideGlobalLoader(key = "manual") {
    const timer = active.get(key);
    if (timer === undefined) return;
    clearTimeout(timer);
    active.delete(key);
    emit();
}

/** Starts the loader for a page change to `href`; same-page and query-only changes are instant, so they are ignored. */
export function beginNavigation(href: string) {
    if (typeof window === "undefined") return;
    let target: URL;
    try {
        target = new URL(href, window.location.href);
    } catch {
        return;
    }
    if (target.origin !== window.location.origin || target.pathname === window.location.pathname) return;
    showGlobalLoader("navigation");
}

/** Link clicks. Capture phase, so it runs before Next's own handler cancels the browser's default. */
function onDocumentClick(event: MouseEvent) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
    beginNavigation(anchor.href);
}

export function GlobalLoader() {
    const pathname = usePathname();
    const busy = useSyncExternalStore(subscribe, () => active.size > 0, () => false);
    const [delayPassed, setDelayPassed] = useState(false);

    // TEMP, for finishing the loader's design: in development, show it for PREVIEW_MS on every page load.
    // Production builds ignore it. Set PREVIEW_MS to 0 (or delete this effect) when the design is final.
    useEffect(() => {
        if (PREVIEW_MS > 0) showGlobalLoader("preview", PREVIEW_MS);
    }, []);

    useEffect(() => {
        document.addEventListener("click", onDocumentClick, true);
        return () => document.removeEventListener("click", onDocumentClick, true);
    }, []);

    // The new page is in place.
    useEffect(() => {
        hideGlobalLoader("navigation");
    }, [pathname]);

    useEffect(() => {
        if (!busy) return;
        const timer = setTimeout(() => setDelayPassed(true), SHOW_DELAY_MS);
        return () => {
            clearTimeout(timer);
            setDelayPassed(false);
        };
    }, [busy]);

    if (!busy || !delayPassed) return null;
    return <LoaderOverlay />;
}

/** The loader on its own: used by `GlobalLoader` and by the sign-in check on first load. */
export function LoaderOverlay({ label = "Loading…" }: { label?: string }) {
    return (
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-background/60 backdrop-blur-sm" data-testid="global-loader">
            <LinkedLoomLoader size={64} label={label} />
        </div>
    );
}
