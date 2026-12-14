"use client";

import { useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CalendarCheck2, Check, CheckCircle2, Clock, ExternalLink, RotateCcw, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "./Reveal";
import { SocialPostPreview, SOCIAL_PLATFORMS, type SocialPlatform } from "./SocialPostPreview";
import { cn } from "@/lib/utils";
import { SAMPLE_STORY } from "./sample-story";

type StepId = "source" | "draft" | "scheduled";

const STEPS: readonly { id: StepId; number: string; label: string; summary: string }[] = [
  {
    id: "source",
    number: "01",
    label: "See the source",
    summary: "Inspect the source link, fetch timestamp, and exact quote Autopilot pulled.",
  },
  {
    id: "draft",
    number: "02",
    label: "Review the draft",
    summary: "Edit the copy, preview it across LinkedIn, X, and Reddit, and approve together.",
  },
  {
    id: "scheduled",
    number: "03",
    label: "See it scheduled",
    summary: "Confirm the unified posting slot across every platform you selected.",
  },
] as const;

const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  linkedin: "LinkedIn",
  x: "X",
  reddit: "Reddit",
};

/** Interactive three-step workflow: Source -> Multi-platform Draft Review -> Scheduled Queue. */
export function SampleDraftDemo() {
  const [activeStep, setActiveStep] = useState<StepId>("source");
  const [draftText, setDraftText] = useState<string>(SAMPLE_STORY.draftText);
  const [selectedPlatforms, setSelectedPlatforms] = useState<SocialPlatform[]>(["linkedin", "x", "reddit"]);
  const [approved, setApproved] = useState(false);
  const reduce = useReducedMotion();

  const edited = draftText.trim() !== SAMPLE_STORY.draftText;
  const activeIndex = STEPS.findIndex((s) => s.id === activeStep);

  const togglePlatform = (platform: SocialPlatform) => {
    setSelectedPlatforms((current) => {
      if (current.includes(platform)) {
        return current.length > 1 ? current.filter((item) => item !== platform) : current;
      }
      return SOCIAL_PLATFORMS.map((item) => item.id).filter(
        (id) => id === platform || current.includes(id)
      );
    });
  };

  const selectStep = (index: number) => {
    const next = STEPS[index];
    if (!next) return;
    setActiveStep(next.id);
    if (next.id === "scheduled") setApproved(true);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const nextIndex = (index + 1) % STEPS.length;
      selectStep(nextIndex);
      document.getElementById(`sample-tab-${STEPS[nextIndex].id}`)?.focus();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prevIndex = (index - 1 + STEPS.length) % STEPS.length;
      selectStep(prevIndex);
      document.getElementById(`sample-tab-${STEPS[prevIndex].id}`)?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      selectStep(0);
      document.getElementById(`sample-tab-${STEPS[0].id}`)?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      selectStep(STEPS.length - 1);
      document.getElementById(`sample-tab-${STEPS[STEPS.length - 1].id}`)?.focus();
    }
  };

  const approveAndSchedule = () => {
    setApproved(true);
    setActiveStep("scheduled");
  };

  const restartWalkthrough = () => {
    setDraftText(SAMPLE_STORY.draftText);
    setSelectedPlatforms(["linkedin", "x", "reddit"]);
    setApproved(false);
    setActiveStep("source");
  };

  const selectedLabel = selectedPlatforms.map((id) => PLATFORM_LABELS[id]).join(" · ");
  const transition = reduce ? { duration: 0.01 } : { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <section
      id="sample-demo"
      aria-labelledby="sample-demo-heading"
      className="border-t border-border bg-card/40 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-[1160px] px-6 sm:px-8">
        <Reveal className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[13px] font-medium text-teal-ink">Interactive draft</p>
            <h2 id="sample-demo-heading" className="mt-2 text-[28px] font-semibold leading-tight sm:text-[34px]">
              Try a draft workflow, step by step.
            </h2>
            <p className="mt-3 max-w-[60ch] text-[15.5px] leading-relaxed text-muted-foreground">
              Follow the same topic from source quote to live multi-platform previews and a unified posting queue — no
              signup required.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-lg border border-teal-ink/30 bg-teal-wash px-3 py-1.5 font-mono text-[12px] font-medium text-teal-ink">
            Interactive workflow · All networks
          </span>
        </Reveal>

        {/* Three-step tab controls */}
        <div
          role="tablist"
          aria-label="Draft workflow steps"
          className="mt-8 grid gap-3 sm:grid-cols-3"
        >
          {STEPS.map((step, index) => {
            const isActive = step.id === activeStep;
            return (
              <button
                key={step.id}
                id={`sample-tab-${step.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`sample-panel-${step.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => selectStep(index)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={cn(
                  "relative flex min-h-14 flex-col items-start rounded-[14px] border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "border-teal-ink/40 bg-card text-foreground"
                    : "border-border bg-card/60 text-muted-foreground hover:border-teal-ink/30 hover:text-foreground"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="sample-demo-active-tab"
                    transition={reduce ? { duration: 0.01 } : { type: "spring", stiffness: 360, damping: 30 }}
                    className="pointer-events-none absolute inset-0 rounded-[14px] ring-1 ring-inset ring-teal-ink/30"
                    aria-hidden="true"
                  />
                )}
                <span className="flex items-center gap-2 font-mono text-[11.5px] font-medium text-teal-ink">
                  <span>STEP {step.number}</span>
                  {step.id === "scheduled" && approved && (
                    <span className="rounded bg-teal-wash px-1.5 py-0.5 text-[10.5px]">Queued</span>
                  )}
                </span>
                <span className="mt-1 text-[15.5px] font-semibold text-foreground">{step.label}</span>
                <span className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{step.summary}</span>
              </button>
            );
          })}
        </div>

        {/* Active step panel */}
        <div className="mt-5 rounded-[18px] border border-border bg-card shadow-[0_1px_2px_rgba(32,36,43,0.04),0_10px_28px_-14px_rgba(32,36,43,0.1)] dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
            <span className="text-[13px] font-medium text-foreground">
              {SAMPLE_STORY.topic} · <span className="text-muted-foreground">{SAMPLE_STORY.persona}</span>
            </span>
            <span className="font-mono text-[11.5px] text-muted-foreground">
              Step {activeIndex + 1} of 3 · {selectedLabel}
            </span>
          </div>

          <AnimatePresence mode="wait">
            {activeStep === "source" && (
              <motion.div
                key="source"
                id="sample-panel-source"
                role="tabpanel"
                aria-labelledby="sample-tab-source"
                tabIndex={0}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={transition}
                className="p-5 sm:p-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 rounded-lg bg-teal-wash px-2.5 py-1 text-[12.5px] font-medium text-teal-ink">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    Source verified before drafting
                  </div>
                  <span className="font-mono text-[12px] text-muted-foreground">
                    Fetched {SAMPLE_STORY.source.fetchedAt}
                  </span>
                </div>

                <div className="mt-5 grid gap-5 lg:grid-cols-12">
                  <div className="rounded-xl border border-border bg-background p-5 lg:col-span-7">
                    <p className="text-[12px] font-medium text-muted-foreground">Primary source</p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-[16px] font-semibold text-foreground">
                      {SAMPLE_STORY.source.title}
                      <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    </p>
                    <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">
                      {SAMPLE_STORY.source.domain}
                    </p>
                    <blockquote className="mt-4 border-l-2 border-teal-ink pl-4 text-[15px] leading-relaxed text-foreground">
                      “{SAMPLE_STORY.source.quote}”
                    </blockquote>
                  </div>

                  <div className="flex flex-col justify-between rounded-xl border border-border bg-background p-5 lg:col-span-5">
                    <div>
                      <p className="text-[12px] font-medium text-muted-foreground">Why this angle was picked</p>
                      <ul className="mt-3 space-y-2.5 text-[13.5px] text-muted-foreground">
                        <li className="flex items-start gap-2">
                          <Check className="mt-0.5 size-4 shrink-0 text-teal-ink" aria-hidden="true" />
                          <span>Matches Founder voice topics: AI usability &amp; customer trust.</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Check className="mt-0.5 size-4 shrink-0 text-teal-ink" aria-hidden="true" />
                          <span>
                            Paired with a second source ({SAMPLE_STORY.secondarySource.domain}) to back the trust claim.
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Check className="mt-0.5 size-4 shrink-0 text-teal-ink" aria-hidden="true" />
                          <span>Passes duplicate check against the last 30 scheduled posts.</span>
                        </li>
                      </ul>
                    </div>

                    <div className="mt-5 flex justify-end">
                      <Button type="button" className="h-11" onClick={() => selectStep(1)}>
                        Review the draft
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
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={transition}
                className="p-5 sm:p-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-wash px-2.5 py-1 text-[12.5px] font-medium text-teal-ink">
                      <Sparkles className="size-3.5" aria-hidden="true" />
                      Fact-checked · {SAMPLE_STORY.qualityScore}/100
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-[12.5px] text-muted-foreground">
                      Live multi-platform preview
                    </span>
                  </div>
                  {edited && (
                    <button
                      type="button"
                      onClick={() => setDraftText(SAMPLE_STORY.draftText)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-teal-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Reset copy
                    </button>
                  )}
                </div>

                <div className="mt-4 grid gap-5 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-6">
                    <div>
                      <label htmlFor="sample-draft-editor" className="block text-[13px] font-medium text-foreground">
                        Post copy
                      </label>
                      <textarea
                        id="sample-draft-editor"
                        rows={7}
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3 text-[14px] leading-relaxed text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                      <p className="mt-1.5 font-mono text-[12px] text-muted-foreground">
                        {SAMPLE_STORY.hashtags.join(" ")} · {draftText.length}/3000 chars
                      </p>
                    </div>

                    <div className="rounded-xl border border-border bg-background p-4">
                      <p className="text-[12.5px] font-medium text-foreground">
                        Approve &amp; schedule together for
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="Target platforms">
                        {SOCIAL_PLATFORMS.map((item) => {
                          const checked = selectedPlatforms.includes(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-pressed={checked}
                              onClick={() => togglePlatform(item.id)}
                              className={cn(
                                "inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                checked
                                  ? "border-teal-ink/40 bg-teal-wash text-teal-ink"
                                  : "border-border bg-card text-muted-foreground hover:text-foreground"
                              )}
                            >
                              <Check
                                className={cn("size-3.5 transition-opacity", checked ? "opacity-100" : "opacity-25")}
                                aria-hidden="true"
                              />
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-3 flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
                        <Clock className="size-3.5 text-teal-ink" aria-hidden="true" />
                        Next slot: <strong className="font-medium text-foreground">{SAMPLE_STORY.proposedSlot}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <Button type="button" variant="outline" className="h-11" onClick={() => selectStep(0)}>
                        Back to source
                      </Button>
                      <Button type="button" className="h-11 flex-1" onClick={approveAndSchedule}>
                        <Send className="mr-2 size-4" aria-hidden="true" />
                        Approve &amp; schedule ({selectedPlatforms.length}{" "}
                        {selectedPlatforms.length === 1 ? "platform" : "platforms"})
                      </Button>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <p className="mb-2 text-[13px] font-medium text-foreground">
                      See how this draft renders per platform
                    </p>
                    <SocialPostPreview content={draftText} />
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
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={transition}
                className="p-5 sm:p-7"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-ink/30 bg-teal-wash px-4 py-3">
                  <div className="flex items-center gap-2.5 text-[14px] font-medium text-foreground">
                    <CalendarCheck2 className="size-4 shrink-0 text-teal-ink" aria-hidden="true" />
                    <span>
                      Approved for {selectedLabel} at{" "}
                      <strong className="font-semibold">{SAMPLE_STORY.proposedSlot}</strong>
                    </span>
                  </div>
                  <span className="font-mono text-[11.5px] text-teal-ink">Local walkthrough</span>
                </div>

                <div className="mt-5 rounded-xl border border-border bg-background p-4">
                  <div className="flex items-center justify-between text-[12px] text-muted-foreground">
                    <span>{SAMPLE_STORY.persona} · Multi-platform schedule</span>
                    <span className="font-mono">Queue · {SAMPLE_STORY.timezone}</span>
                  </div>

                  <ul className="mt-3 divide-y divide-border text-[13.5px]">
                    {selectedPlatforms.map((platform) => (
                      <li key={platform} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-foreground">
                            {PLATFORM_LABELS[platform]} ·{" "}
                            <span className="font-normal text-muted-foreground">
                              {draftText.split("\n")[0] || SAMPLE_STORY.topic}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[12px] text-muted-foreground">
                            {SAMPLE_STORY.proposedSlotShort}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-teal-wash px-2 py-0.5 text-[11.5px] font-medium text-teal-ink">
                            Scheduled
                          </span>
                        </div>
                      </li>
                    ))}

                    <li className="flex flex-wrap items-center justify-between gap-2 py-3 text-muted-foreground">
                      <span>Next slot · Wed 09:00 · Open window</span>
                      <span className="rounded-lg border border-border px-2 py-0.5 text-[11.5px]">Open</span>
                    </li>
                  </ul>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <Button type="button" variant="outline" className="h-11" onClick={restartWalkthrough}>
                    <RotateCcw className="mr-2 size-4" aria-hidden="true" />
                    Restart walkthrough
                  </Button>
                  <Button type="button" variant="outline" className="h-11" onClick={() => selectStep(1)}>
                    Edit draft or platforms
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
