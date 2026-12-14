"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Calm lifecycle highlight loop specified in LANDING-BRIEF.md: steps through the 3 stages
 * every 2.8s, pauses on hover/focus, and stops completely under prefers-reduced-motion.
 */
export function AutopilotLifecyclePills({ steps }: { steps: readonly string[] }) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (reduced || paused) return;
    const id = window.setInterval(() => {
      setActive((prev) => (prev + 1) % steps.length);
    }, 2800);
    return () => window.clearInterval(id);
  }, [reduced, paused, steps.length]);

  return (
    <ol
      className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-2 text-[14px] font-medium"
      aria-label="Steps"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {steps.map((label, i) => {
        const highlighted = !reduced && active === i;
        return (
          <li key={label} className="flex items-center gap-2">
            <a
              href={`#how-step-${i + 1}`}
              onClick={() => setActive(i)}
              className={cn(
                "inline-flex min-h-10 items-center rounded-lg border px-2.5 py-1 transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                highlighted
                  ? "border-teal-ink/45 bg-teal-wash text-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-teal-ink/35 hover:text-foreground"
              )}
            >
              <span
                className={cn(
                  "mr-1.5 font-mono text-[12px] transition-colors duration-300",
                  highlighted ? "text-teal-ink" : "text-muted-foreground"
                )}
              >
                {i + 1}
              </span>
              {label}
            </a>
            {i < steps.length - 1 && (
              <span aria-hidden="true" className="text-muted-foreground">
                →
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
