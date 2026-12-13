"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  ExternalLink,
  FileText,
  Link2,
  RotateCcw,
  Send,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { Reveal } from "./Reveal";
import { SAMPLE_STORY } from "./sample-story";

type StepId = "source" | "draft" | "scheduled";

const EASE = [0.22, 1, 0.36, 1] as const;

const STEPS: ReadonlyArray<{
  id: StepId;
  num: string;
  label: string;
  summary: string;
}> = [
  {
    id: "source",
    num: "01",
    label: "See the source",
    summary: "Check the fetched article and verbatim quote before anything is written.",
  },
  {
    id: "draft",
    num: "02",
    label: "Review the draft",
    summary: "Edit the LinkedIn draft, verify the fact-check score, and check the proposed slot.",
  },
  {
    id: "scheduled",
    num: "03",
    label: "See it scheduled",
    summary: "Approve once and the post lands in your persona's next free posting window.",
  },
];

/**
 * Priority 2: Interactive three-step sample demo using static example data.
 * Keyboard-accessible tablist (ArrowLeft/ArrowRight/Home/End) + sliding active indicator
 * and smooth panel cross-fade. Works completely without signup or a LinkedIn connection.
 */
export function SampleDraftDemo() {
  const [activeStep, setActiveStep] = useState<StepId>("source");
  const [draftText, setDraftText] = useState<string>(SAMPLE_STORY.draftText);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeIndex = STEPS.findIndex((s) => s.id === activeStep);
  const edited = draftText.trim() !== SAMPLE_STORY.draftText;

  const selectStep = (index: number, focusTab = false) => {
    const wrapped = (index + STEPS.length) % STEPS.length;
    setActiveStep(STEPS[wrapped].id);
    if (focusTab) tabRefs.current[wrapped]?.focus();
  };

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      selectStep(index + 1, true);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      selectStep(index - 1, true);
    } else if (event.key === "Home") {
      event.preventDefault();
      selectStep(0, true);
    } else if (event.key === "End") {
      event.preventDefault();
      selectStep(STEPS.length - 1, true);
    }
  };

  const restartSample = () => {
    setDraftText(SAMPLE_STORY.draftText);
    setActiveStep("source");
  };

  return (
    <section
      id="sample-demo"
      aria-labelledby="sample-demo-heading"
      className="scroll-mt-20 border-t border-border"
    >
      <div className="mx-auto w-full max-w-[1200px] px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-[13px] font-medium text-teal-ink">Interactive sample</p>
            <h2 id="sample-demo-heading" className="mt-2 text-[28px] font-semibold leading-tight sm:text-[34px]">
              Try a sample draft, step by step.
            </h2>
            <p className="mt-3 max-w-[62ch] text-[16px] leading-relaxed text-muted-foreground">
              Click through the same story from source quote to scheduled slot. Static example data—no signup
              or LinkedIn connection needed.
            </p>
          </div>

          <span className="inline-flex w-fit items-center rounded-lg border border-teal-ink/30 bg-teal-wash px-3 py-1.5 font-mono text-[12px] font-medium text-teal-ink">
            Sample workflow · Read-only demo
          </span>
        </Reveal>

        {/* Accessible tablist with shared-element sliding highlight */}
        <div
          role="tablist"
          aria-label="Sample draft walkthrough steps"
          className="mt-8 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
        >
          {STEPS.map((step, idx) => {
            const selected = step.id === activeStep;
            return (
              <button
                key={step.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`sample-tab-${step.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`sample-panel-${step.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => selectStep(idx)}
                onKeyDown={(e) => onTabKeyDown(e, idx)}
                className={cn(
                  "relative flex min-h-14 flex-col items-start rounded-[14px] border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-transparent text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-teal-ink/40 hover:text-foreground"
                )}
              >
                {selected && (
                  <motion.span
                    layoutId="sample-demo-active-tab"
                    transition={{ type: "spring", stiffness: 380, damping: 34 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-[14px] border border-teal-ink bg-teal-wash"
                  />
                )}
                <span className="relative z-10 flex w-full items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold text-foreground">
                    <span className="mr-2 font-mono text-[12px] text-teal-ink">{step.num}</span>
                    {step.label}
                  </span>
                  {idx < activeIndex && (
                    <Check className="size-4 shrink-0 text-teal-ink" aria-hidden="true" />
                  )}
                </span>
                <span className="relative z-10 mt-1 text-[12.5px] leading-snug text-muted-foreground">{step.summary}</span>
              </button>
            );
          })}
        </div>

        {/* Active step panel */}
        <div className="mt-5 overflow-hidden rounded-[18px] border border-border bg-card shadow-[0_1px_2px_rgba(32,36,43,0.04),0_12px_32px_-12px_rgba(32,36,43,0.12)] dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2.5 sm:px-6">
            <span className="text-[13px] font-medium">
              {SAMPLE_STORY.topic} · <span className="text-muted-foreground">{SAMPLE_STORY.persona}</span>
            </span>
            <span className="rounded-md border border-teal-ink/30 bg-teal-wash px-2 py-0.5 font-mono text-[11px] font-medium text-teal-ink">
              Sample data · Step {activeIndex + 1} of 3
            </span>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {activeStep === "source" && (
              <motion.div
                key="source"
                id="sample-panel-source"
                role="tabpanel"
                aria-labelledby="sample-tab-source"
                tabIndex={0}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: EASE }}
                className="space-y-5 p-5 sm:p-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 rounded-lg bg-teal-wash px-2.5 py-1 text-[12.5px] font-medium text-teal-ink">
                    <Link2 className="size-3.5" aria-hidden="true" />
                    Source verified · Fresh within 48 hours
                  </div>
                  <span className="font-mono text-[12px] text-muted-foreground">
                    Fetched {SAMPLE_STORY.source.fetchedAt}
                  </span>
                </div>

                <div className="grid gap-4 lg:grid-cols-12">
                  <div className="rounded-xl border border-border bg-background/60 p-4 sm:p-5 lg:col-span-7">
                    <p className="text-[12px] font-medium text-muted-foreground">Primary sample source</p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-[16px] font-semibold text-foreground">
                      {SAMPLE_STORY.source.title}
                      <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    </p>
                    <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">
                      {SAMPLE_STORY.source.domain}
                    </p>

                    <blockquote className="mt-4 rounded-r-xl border-l-2 border-teal-ink bg-teal-wash/60 px-4 py-3 text-[14.5px] leading-relaxed text-foreground">
                      “{SAMPLE_STORY.source.quote}”
                    </blockquote>
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-border bg-background/60 p-4 sm:p-5 lg:col-span-5">
                    <div>
                      <p className="text-[12px] font-medium text-muted-foreground">Why Autopilot picked it</p>
                      <ul className="mt-3 space-y-2.5 text-[13.5px]">
                        <li className="flex items-start gap-2">
                          <Check className="mt-0.5 size-4 shrink-0 text-teal-ink" aria-hidden="true" />
                          <span>Matches persona topics: AI in products, SaaS</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Check className="mt-0.5 size-4 shrink-0 text-teal-ink" aria-hidden="true" />
                          <span>Verbatim quote extracted and stored with URL</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Check className="mt-0.5 size-4 shrink-0 text-teal-ink" aria-hidden="true" />
                          <span>Paired with a second source ({SAMPLE_STORY.secondarySource.domain})</span>
                        </li>
                      </ul>
                    </div>

                    <div className="mt-5 border-t border-border pt-4">
                      <Button type="button" className="group h-11 w-full sm:w-auto" onClick={() => selectStep(1)}>
                        Review the draft
                        <ArrowRight className="transition-transform duration-200 group-hover:translate-x-0.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeStep === "draft" && (
              <motion.div
                key="draft"
                id="sample-panel-draft"
                role="tabpanel"
                aria-labelledby="sample-tab-draft"
                tabIndex={0}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: EASE }}
                className="space-y-5 p-5 sm:p-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-wash px-2.5 py-1 text-[12.5px] font-medium text-teal-ink">
                      <ShieldCheck className="size-3.5" aria-hidden="true" />
                      Fact-checked · {SAMPLE_STORY.qualityScore}/100
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-[12.5px] text-muted-foreground">
                      <FileText className="size-3.5" aria-hidden="true" />
                      Sample draft · Editable locally
                    </span>
                  </div>
                  {edited && (
                    <button
                      type="button"
                      onClick={() => setDraftText(SAMPLE_STORY.draftText)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-teal-ink hover:underline"
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Reset sample text
                    </button>
                  )}
                </div>

                <div className="grid gap-5 lg:grid-cols-12">
                  <div className="space-y-2 lg:col-span-7">
                    <label htmlFor="sample-draft-editor" className="block text-[13px] font-medium text-foreground">
                      Sample LinkedIn post text
                    </label>
                    <textarea
                      id="sample-draft-editor"
                      rows={8}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-4 py-3 text-[14.5px] leading-relaxed text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                    <p className="font-mono text-[12px] text-muted-foreground">
                      {SAMPLE_STORY.hashtags.join(" ")} · {draftText.length}/3000 chars
                    </p>
                  </div>

                  <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-background/60 p-4 sm:p-5 lg:col-span-5">
                    <div className="space-y-3">
                      <div>
                        <p className="text-[12px] font-medium text-muted-foreground">Proposed posting slot</p>
                        <p className="mt-1 text-[15px] font-semibold text-foreground">
                          {SAMPLE_STORY.proposedSlot}
                        </p>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                          {SAMPLE_STORY.timezone}. Nothing publishes without your approval by default.
                        </p>
                      </div>

                      <div className="rounded-lg border border-border bg-card p-3">
                        <p className="text-[11.5px] font-medium text-muted-foreground">Supporting quote attached</p>
                        <p className="mt-1 text-[12.5px] italic text-foreground">
                          “{SAMPLE_STORY.source.quote}”
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                          {SAMPLE_STORY.source.domain}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                      <Button type="button" variant="outline" className="h-11" onClick={() => selectStep(0)}>
                        <ArrowLeft />
                        See source
                      </Button>
                      <Button type="button" className="h-11 flex-1 transition-transform active:translate-y-px" onClick={() => selectStep(2)}>
                        <Send />
                        Approve &amp; schedule sample
                      </Button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeStep === "scheduled" && (
              <motion.div
                key="scheduled"
                id="sample-panel-scheduled"
                role="tabpanel"
                aria-labelledby="sample-tab-scheduled"
                tabIndex={0}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: EASE }}
                className="space-y-5 p-5 sm:p-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-ink/30 bg-teal-wash px-4 py-3">
                  <div className="flex items-center gap-2.5 text-[14px] font-medium text-foreground">
                    <CalendarClock className="size-4 shrink-0 text-teal-ink" aria-hidden="true" />
                    <span>
                      Sample scheduled on LinkedIn for{" "}
                      <strong className="font-semibold">{SAMPLE_STORY.proposedSlot}</strong>
                    </span>
                  </div>
                  <span className="font-mono text-[11.5px] text-teal-ink">Sample state · Not published</span>
                </div>

                <div className="overflow-hidden rounded-xl border border-border bg-background/60">
                  <div className="flex items-center justify-between border-b border-border px-4 py-2.5 text-[12px] text-muted-foreground">
                    <span className="font-mono">Queue · {SAMPLE_STORY.timezone}</span>
                    <span>Published once at slot time</span>
                  </div>
                  <ol className="divide-y divide-border">
                    <li className="grid grid-cols-[84px_1fr_auto] items-center gap-3 px-4 py-3 text-[13.5px]">
                      <span className="font-mono text-[12px] text-muted-foreground">Dec 10 · 09:30</span>
                      <span className="truncate text-muted-foreground">
                        Shipping small and often beat our quarterly big-bang releases.
                      </span>
                      <span className="rounded-lg border border-border px-2 py-0.5 text-[11.5px] text-muted-foreground">
                        Published
                      </span>
                    </li>
                    <motion.li
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.28, delay: 0.08, ease: EASE }}
                      className="grid grid-cols-[84px_1fr_auto] items-center gap-3 bg-teal-wash/40 px-4 py-3.5 text-[13.5px]"
                    >
                      <span className="font-mono text-[12px] font-medium text-teal-ink">Dec 14 · 09:00</span>
                      <span className="truncate font-medium text-foreground">
                        {draftText.split("\n")[0] || SAMPLE_STORY.topic}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-teal-wash px-2 py-0.5 text-[11.5px] font-medium text-teal-ink">
                        <CalendarClock className="size-3" aria-hidden="true" />
                        Scheduled (sample)
                      </span>
                    </motion.li>
                    <li className="grid grid-cols-[84px_1fr_auto] items-center gap-3 px-4 py-3 text-[13.5px]">
                      <span className="font-mono text-[12px] text-muted-foreground">Dec 15 · 09:30</span>
                      <span className="truncate text-muted-foreground">
                        We moved our standups to async. Here&apos;s what happened after a month.
                      </span>
                      <span className="rounded-lg border border-border px-2 py-0.5 text-[11.5px] text-muted-foreground">
                        Scheduled
                      </span>
                    </li>
                  </ol>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <Button type="button" variant="outline" className="h-11" onClick={restartSample}>
                    <RotateCcw />
                    Restart sample
                  </Button>
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="button" variant="ghost" className="h-11" onClick={() => selectStep(1)}>
                      <ArrowLeft />
                      Back to draft
                    </Button>
                    <Button asChild className="group h-11 px-5">
                      <Link href={Routes.REGISTER}>
                        Try with your own sources
                        <ArrowRight className="transition-transform duration-200 group-hover:translate-x-0.5" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
