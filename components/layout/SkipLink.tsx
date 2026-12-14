/** First focusable element on every page: jumps past the navigation to <main id="main">. Visible only when focused. */
export function SkipLink({ targetId = "main" }: { targetId?: string }) {
    return (
        <a
            href={`#${targetId}`}
            className="sr-only z-[100] rounded-lg bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-lg ring-2 ring-ring focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
            Skip to main content
        </a>
    );
}
