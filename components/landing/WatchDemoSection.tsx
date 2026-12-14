"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronUp, Play, Captions } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "./Reveal";
import { SAMPLE_STORY } from "./sample-story";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Priority 3: Optional "Watch the demo" clip placed further down the page.
 * Uses the same sample story as the hero and 3-step demo, with a poster image and WebVTT captions.
 * Collapsed by default behind an explicit button so nothing autoplays unasked.
 */
export function WatchDemoSection() {
  const [open, setOpen] = useState(false);

  return (
    <section
      id="watch-demo"
      aria-labelledby="watch-demo-heading"
      className="scroll-mt-20 border-t border-border"
    >
      <div className="mx-auto w-full max-w-[1200px] px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <Reveal className="rounded-[20px] border border-border bg-card p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-[13px] font-medium text-teal-ink">
                <Captions className="size-4" aria-hidden="true" />
                Product clip · 16 seconds · Captioned
              </p>
              <h2 id="watch-demo-heading" className="mt-1.5 text-[22px] font-semibold leading-snug sm:text-[26px]">
                Prefer to watch the workflow in 16 seconds?
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
                See the supporting quote opened, the “{SAMPLE_STORY.topic}” draft reviewed, and the post placed
                into its scheduled posting slot.
              </p>
            </div>

            <Button
              type="button"
              variant={open ? "outline" : "default"}
              aria-expanded={open}
              aria-controls="watch-demo-player"
              onClick={() => setOpen((v) => !v)}
              className="h-12 shrink-0 px-5 text-[15px] transition-transform active:translate-y-px"
            >
              {open ? (
                <>
                  Hide demo
                  <ChevronUp />
                </>
              ) : (
                <>
                  <Play className="size-4" aria-hidden="true" />
                  Watch the demo
                  <ChevronDown />
                </>
              )}
            </Button>
          </div>

          <AnimatePresence initial={false}>
            {open && (
              <motion.div
                id="watch-demo-player"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.26, ease: EASE }}
                className="overflow-hidden"
              >
                <div className="mt-6 space-y-4 border-t border-border pt-6">
                  <div className="overflow-hidden rounded-[14px] border border-border bg-background">
                    <video
                      controls
                      playsInline
                      preload="metadata"
                      poster="/assets/demo-product-poster.jpg"
                      aria-label="Product demo: opens a supporting source quote, reviews the draft, and approves it into the scheduled posting slot."
                      className="block aspect-video w-full"
                    >
                      <source src="/assets/demo-product-video.webm" type="video/webm" />
                      <track
                        kind="captions"
                        src="/assets/demo-product-video.vtt"
                        srcLang="en"
                        label="English captions"
                        default
                      />
                    </video>
                  </div>
                  <p className="font-mono text-[12px] text-muted-foreground">
                    Captured from the running workspace · Captions included via WebVTT track (toggle CC in player controls).
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Reveal>
      </div>
    </section>
  );
}
