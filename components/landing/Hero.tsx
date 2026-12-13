import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Routes } from "@/lib/routes";
import { AUTOPILOT_ACCESS_LABEL, START_FREE_PROMISE } from "@/lib/marketing";

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-10 px-4 pb-16 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:pb-24 lg:pt-20">
        <div className="lg:col-span-6">
          <p className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1 text-[13px] font-medium">
            <span className="size-1.5 rounded-full bg-teal-ink" aria-hidden="true" />
            Autopilot
            <span className="text-muted-foreground">· {AUTOPILOT_ACCESS_LABEL}</span>
          </p>

          <h1 className="mt-6 text-[40px] font-semibold leading-[1.05] sm:text-[52px] lg:text-[58px]">
            LinkedIn posts that start with research, not a blank page.
          </h1>

          <p className="mt-6 max-w-[34rem] text-[17px] leading-relaxed text-muted-foreground sm:text-[18px]">
            LinkedLoom follows the sources you choose, drafts posts in your voice with the links behind every
            claim, and queues them on your calendar. You approve every Autopilot draft by default.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild className="h-12 px-6 text-[15px]">
              <Link href={Routes.REGISTER}>
                Start free
                <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-12 px-6 text-[15px]">
              <a href="#sample-demo">Try a sample draft</a>
            </Button>
          </div>
          <p className="mt-3 max-w-[34rem] text-[13.5px] leading-relaxed text-muted-foreground">{START_FREE_PROMISE}</p>

          <ul className="mt-6 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[12.5px] text-muted-foreground">
            <li>LinkedIn only</li>
            <li aria-hidden="true">·</li>
            <li>Approval on by default</li>
            <li aria-hidden="true">·</li>
            <li>Pause any time</li>
          </ul>
        </div>

        <div className="lg:col-span-6 lg:pl-4">
          <figure className="mx-auto max-w-[540px]">
            <Image
              src="/assets/hero-browser-mockup.png"
              alt="LinkedLoom draft review screen framed in a Chrome browser window on a warm off-white background showing the opening lines of a LinkedIn draft ('We shipped three AI features last quarter. Only one stuck.'), the proposed posting slot (Mon, Dec 14, 09:00 AM GMT+5:30) with an Approve and schedule button, and the supporting source quote ('Features tied to an existing daily task kept 3x more weekly users than open-ended assistants.')."
              width={1080}
              height={1350}
              priority
              sizes="(min-width: 1024px) 540px, (min-width: 640px) 540px, 100vw"
              className="h-auto w-full rounded-[16px]"
            />
            <figcaption className="mt-2.5 text-center font-mono text-[12px] text-muted-foreground">
              Real draft review screen · Seeded example data
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
