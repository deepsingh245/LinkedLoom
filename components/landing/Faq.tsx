"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { Routes } from "@/lib/routes";
import { APPROVAL_PROMISE, AUTOPILOT_AVAILABLE } from "@/lib/marketing";
import { cn } from "@/lib/utils";
import { Reveal } from "./Reveal";

const EASE = [0.22, 1, 0.36, 1] as const;

const FAQS: { q: string; a: React.ReactNode }[] = [
  {
    q: "Will LinkedLoom post without asking me?",
    a: "Not unless you turn that on. Every persona starts with manual approval. Auto-publish is a per-persona setting that stays off until you enable it and confirm. Stop all prevents Autopilot from researching or scheduling anything new; posts already scheduled stay queued until you unschedule them.",
  },
  {
    q: "Which platforms does it support?",
    a: "LinkedIn, X, and Reddit. LinkedLoom shapes each draft for the channels you select and never shows an account as connected until you authorise it.",
  },
  {
    q: "Where does Autopilot get its ideas?",
    a: "From the sources you give each persona: RSS feeds and websites, plus optional web search. Each draft lists the sources it used and when they were fetched.",
  },
  {
    q: "Which AI models does it use?",
    a: "Google Gemini by default. Autopilot can also run on your own Gemini or OpenAI API key instead of LinkedLoom credits.",
  },
  {
    q: "What does “early access” mean?",
    a: AUTOPILOT_AVAILABLE
      ? "Autopilot is new and still being refined, and every new account can use it. The AI writer, multi-platform previews, calendar and analytics are available as soon as you create an account."
      : "Autopilot is new and still being rolled out, and it isn't open to new accounts yet. The AI writer, multi-platform previews, calendar and analytics are available as soon as you create an account.",
  },
  {
    q: "What happens to my data?",
    a: (
      <>
        We store what&apos;s needed to run your workspace: drafts, sources, schedules and your connected accounts.
        The details are in our{" "}
        <Link href="/privacy" className="font-medium text-teal-ink underline underline-offset-4">
          privacy policy
        </Link>
        .
      </>
    ),
  },
];

export function Faq() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-20 border-t border-border bg-card/40">
      <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 gap-10 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-28">
        <Reveal className="lg:col-span-4">
          <h2 id="faq-heading" className="text-[28px] font-semibold leading-tight sm:text-[34px]">
            Questions, answered.
          </h2>
          <p className="mt-4 text-[16px] leading-relaxed text-muted-foreground">
            Anything else? Ask us, or create an account and look around. {APPROVAL_PROMISE}
          </p>
          <div className="mt-4 flex flex-wrap gap-x-6">
            <Link
              href={Routes.CONTACT}
              className="inline-flex min-h-11 items-center text-[15px] font-medium text-teal-ink underline-offset-4 hover:underline"
            >
              Contact us
            </Link>
            <Link
              href={Routes.REGISTER}
              className="inline-flex min-h-11 items-center text-[15px] font-medium text-teal-ink underline-offset-4 hover:underline"
            >
              Create a free account
            </Link>
          </div>
        </Reveal>

        <Reveal delay={60} className="lg:col-span-8">
          <div className="divide-y divide-border border-y border-border">
            {FAQS.map(({ q, a }, i) => {
              const isOpen = openIndex === i;
              const panelId = `faq-panel-${i}`;
              return (
                <div key={q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(isOpen ? null : i)}
                    className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-6 py-4 text-left text-[16px] font-medium transition-colors hover:text-teal-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>{q}</span>
                    <Plus
                      className={cn(
                        "size-5 shrink-0 text-muted-foreground transition-transform duration-200",
                        isOpen && "rotate-45 text-teal-ink"
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={panelId}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: EASE }}
                        className="overflow-hidden"
                      >
                        <p className="max-w-[65ch] pb-5 text-[15px] leading-relaxed text-muted-foreground">{a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
