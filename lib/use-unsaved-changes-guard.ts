"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { hideGlobalLoader } from "@/components/shared/GlobalLoader";
import { useRouter } from "@/lib/use-router";
import { guardedDestination } from "@/lib/posts/unsaved";

/** Where the person was heading when the guard stopped them. */
export type PendingNavigation = { kind: "link"; href: string } | { kind: "back" };

/**
 * While `dirty`, stops the ways of leaving a page that would lose work and lets the page ask first:
 * in-app link clicks (sidebar, breadcrumbs, any `<a>`), the browser Back button, and closing or reloading the tab
 * (the browser's own prompt; its wording can't be changed).
 *
 * `pending` is set when something was stopped. Call `proceed()` to carry on to where they were going (after saving
 * or discarding) or `stay()` to cancel. Navigation the page starts itself with `router.push` is never stopped.
 */
export function useUnsavedChangesGuard(dirty: boolean) {
    const router = useRouter();
    const [pending, setPending] = useState<PendingNavigation | null>(null);
    const dirtyRef = useRef(dirty);
    const bypass = useRef(false);
    // We add one extra history entry while dirty so the Back button lands on this page first and we can ask.
    const sentinel = useRef(false);

    useEffect(() => {
        dirtyRef.current = dirty;
    }, [dirty]);

    useEffect(() => {
        if (!dirty) return;
        const onBeforeUnload = (event: BeforeUnloadEvent) => {
            if (bypass.current) return;
            event.preventDefault();
            event.returnValue = "";
        };
        const onClick = (event: MouseEvent) => {
            if (bypass.current || event.defaultPrevented) return;
            const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
            if (!(anchor instanceof HTMLAnchorElement)) return;
            const href = guardedDestination(
                {
                    href: anchor.href,
                    target: anchor.getAttribute("target"),
                    download: anchor.hasAttribute("download"),
                    button: event.button,
                    ctrlKey: event.ctrlKey,
                    metaKey: event.metaKey,
                    shiftKey: event.shiftKey,
                    altKey: event.altKey,
                },
                window.location.href,
            );
            if (!href) return;
            // Capture phase: runs before Next's Link handler, which never sees this click.
            event.preventDefault();
            event.stopPropagation();
            // The global loader's own click listener ran first and started its page-change loader; nothing is loading.
            hideGlobalLoader("navigation");
            setPending({ kind: "link", href });
        };
        window.addEventListener("beforeunload", onBeforeUnload);
        document.addEventListener("click", onClick, true);
        if (!sentinel.current) {
            window.history.pushState(window.history.state, "", window.location.href);
            sentinel.current = true;
        }
        return () => {
            window.removeEventListener("beforeunload", onBeforeUnload);
            document.removeEventListener("click", onClick, true);
        };
    }, [dirty]);

    useEffect(() => {
        const onPopState = () => {
            if (bypass.current) return;
            if (!dirtyRef.current) {
                // Back from our extra entry while clean: we're on the real entry now.
                sentinel.current = false;
                return;
            }
            // Back from the extra entry: put it back so the page stays put, and ask.
            window.history.pushState(window.history.state, "", window.location.href);
            sentinel.current = true;
            setPending({ kind: "back" });
        };
        window.addEventListener("popstate", onPopState);
        return () => window.removeEventListener("popstate", onPopState);
    }, []);

    const stay = useCallback(() => setPending(null), []);

    const proceed = useCallback(() => {
        const target = pending;
        setPending(null);
        if (!target) return;
        bypass.current = true;
        // Re-arm shortly after, in case the page is still here (a failed navigation).
        window.setTimeout(() => {
            bypass.current = false;
        }, 2000);
        if (target.kind === "link") router.push(target.href);
        else window.history.go(sentinel.current ? -2 : -1);
    }, [pending, router]);

    return { pending, stay, proceed };
}
