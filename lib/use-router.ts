"use client";

import { useMemo } from "react";
import { useRouter as useNextRouter } from "next/navigation";
import { beginNavigation } from "@/components/shared/GlobalLoader";

type NextRouter = ReturnType<typeof useNextRouter>;

/**
 * Drop-in replacement for next/navigation's `useRouter`: `push` and `replace` also start the global loader
 * (components/shared/GlobalLoader.tsx) when they change the page. Query-only changes don't show it.
 */
export function useRouter(): NextRouter {
    const router = useNextRouter();
    return useMemo<NextRouter>(
        () => ({
            ...router,
            push: (href, options) => {
                beginNavigation(href);
                router.push(href, options);
            },
            replace: (href, options) => {
                beginNavigation(href);
                router.replace(href, options);
            },
        }),
        [router],
    );
}
