"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Routes } from "@/lib/routes";
import { AUTOPILOT_ACCESS_LABEL, START_FREE_PROMISE } from "@/lib/marketing";

const EASE = [0.22, 1, 0.36, 1] as const;

export function Hero() {
  const reduced = useReducedMotion();
  const tx = (delay: number, duration = 0.32) =>
    reduced ? { duration: 0 } : { duration, delay, ease: EASE };

  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-10 px-4 pb-16 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:pb-24 lg:pt-20">
        <div className="lg:col-span-6">
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={tx(0, 0.28)}
            className="hero-motion inline-flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1 text-[13px] font-medium"
          >
            <span className="relative flex size-2" aria-hidden="true">
              <span className="absolute inline-flex size-full rounded-full bg-teal-ink opacity-50 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2 rounded-full bg-teal-ink" />
            </span>
            Autopilot
            <span className="text-muted-foreground">· {AUTOPILOT_ACCESS_LABEL}</span>
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={tx(0.05)}
            className="hero-motion mt-6 text-[40px] font-semibold leading-[1.05] sm:text-[52px] lg:text-[58px]"
          >
            Social posts that start with research, not a blank page.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={tx(0.1)}
            className="hero-motion mt-6 max-w-[34rem] text-[17px] leading-relaxed text-muted-foreground sm:text-[18px]"
          >
            LinkedLoom follows the sources you choose, drafts posts in your voice with the links behind every
            claim, and queues them on your calendar. You approve every Autopilot draft by default.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={tx(0.15)}
            className="hero-motion mt-8 flex flex-col gap-3 sm:flex-row"
          >
            <Button asChild className="group h-12 px-6 text-[15px] transition-transform active:translate-y-px">
              <Link href={Routes.REGISTER}>
                Start free
                <ArrowRight className="transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-12 px-6 text-[15px] transition-transform active:translate-y-px"
            >
              <a href="#sample-demo">Try an interactive draft</a>
            </Button>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={tx(0.2, 0.28)}
            className="hero-motion"
          >
            <p className="mt-3 max-w-[34rem] text-[13.5px] leading-relaxed text-muted-foreground">{START_FREE_PROMISE}</p>

            <ul className="mt-6 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[12.5px] text-muted-foreground">
              <li>LinkedIn · X · Reddit</li>
              <li aria-hidden="true">·</li>
              <li>Approval on by default</li>
              <li aria-hidden="true">·</li>
              <li>Pause any time</li>
            </ul>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={tx(0.12, 0.38)}
          className="hero-motion lg:col-span-6 lg:pl-4"
        >
          <figure className="mx-auto max-w-[600px] lg:max-w-none">
            <Image
              src="/assets/hero-straight-light.png"
              alt="LinkedLoom desktop approval inbox in a Safari browser frame in light mode, showing the draft text ('We shipped three AI features last quarter. Only one stuck.'), proposed posting slot (Wed, Dec 16, 09:00 AM GMT+5:30), Approve and schedule action, and supporting source quote."
              width={866}
              height={576}
              priority
              sizes="(min-width: 1024px) 580px, (min-width: 640px) 580px, 100vw"
              className="h-auto w-full dark:hidden"
            />
            <Image
              src="/assets/hero-straight-dark.png"
              alt="LinkedLoom desktop approval inbox in a Safari browser frame in dark mode, showing the draft text ('We shipped three AI features last quarter. Only one stuck.'), proposed posting slot (Wed, Dec 16, 09:00 AM GMT+5:30), Approve and schedule action, and supporting source quote."
              width={866}
              height={576}
              priority
              sizes="(min-width: 1024px) 580px, (min-width: 640px) 580px, 100vw"
              className="hidden h-auto w-full dark:block"
            />
          </figure>
        </motion.div>
      </div>
    </section>
  );
}
