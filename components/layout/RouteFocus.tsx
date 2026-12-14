"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * After a client-side navigation (a new pathname, not a query-string change), move keyboard and screen-reader focus
 * to the new page's main heading so people know where they landed, instead of staying on the link they clicked.
 * The first page load is left alone (the browser already starts at the top). Next.js' route announcer also reads the
 * new document title.
 */
export function RouteFocus({ mainId = "main" }: { mainId?: string }) {
    const pathname = usePathname();
    const previous = useRef<string | null>(null);

    useEffect(() => {
        if (previous.current === null) {
            previous.current = pathname;
            return;
        }
        if (previous.current === pathname) return;
        previous.current = pathname;

        let attempts = 0;
        let timer: ReturnType<typeof setTimeout>;
        // Pages render their heading after data loads; look for it for a short while.
        const focusHeading = () => {
            const main = document.getElementById(mainId);
            const heading = main?.querySelector<HTMLElement>("h1");
            const target = heading ?? (attempts >= 10 ? main : null);
            if (!target) {
                attempts += 1;
                timer = setTimeout(focusHeading, 100);
                return;
            }
            // Don't steal focus if the page already put it somewhere on purpose (e.g. an input with autofocus).
            const active = document.activeElement;
            if (active && active !== document.body && main?.contains(active) && active !== main) return;
            if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
            target.focus({ preventScroll: false });
        };
        timer = setTimeout(focusHeading, 50);
        return () => clearTimeout(timer);
    }, [pathname, mainId]);

    return null;
}
