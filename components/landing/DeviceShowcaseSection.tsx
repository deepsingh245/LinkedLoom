import Image from "next/image";
import { Reveal } from "./Reveal";

/**
 * Desktop and mobile hardware mockups exported from shots.so with transparent backgrounds
 * so they sit directly on the page without outer CSS borders.
 */
export function DeviceShowcaseSection() {
  return (
    <section
      aria-labelledby="devices-heading"
      className="border-t border-border bg-card/30"
    >
      <div className="mx-auto w-full max-w-[1200px] px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-[13px] font-medium text-teal-ink">Desktop &amp; mobile</p>
            <h2 id="devices-heading" className="mt-2 text-[28px] font-semibold leading-tight sm:text-[34px]">
              Review sourced drafts from your desk or your phone.
            </h2>
            <p className="mt-3 max-w-[62ch] text-[16px] leading-relaxed text-muted-foreground">
              Check the supporting quote, adjust the copy if needed, and approve into the next posting window from
              desktop or mobile.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-md border border-teal-ink/30 bg-teal-wash px-2 py-0.5 font-mono text-[11.5px] font-medium text-teal-ink">
            Example data
          </span>
        </Reveal>

        <div className="mt-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-6">
          <Reveal delay={0} className="lg:col-span-8">
            <figure className="group">
              <Image
                src="/assets/mockup-desktop-draft-review.png"
                alt="Desktop MacBook mockup of LinkedLoom's Autopilot approval inbox with a draft open, showing the opening lines, next free posting slot (Mon, Dec 14, 09:00 AM GMT+5:30), and supporting source quote."
                width={2880}
                height={1800}
                sizes="(min-width: 1024px) 760px, 100vw"
                className="h-auto w-full transition-transform duration-300 ease-out group-hover:-translate-y-1"
              />
              <figcaption className="mt-2 text-center font-mono text-[12px] text-muted-foreground">
                Desktop approval inbox &amp; review drawer
              </figcaption>
            </figure>
          </Reveal>

          <Reveal delay={110} className="mx-auto w-full max-w-[270px] lg:col-span-4 lg:max-w-[290px]">
            <figure className="group">
              <Image
                src="/assets/mockup-mobile-draft-review.png"
                alt="Mobile iPhone mockup of LinkedLoom's draft review screen showing the opening lines, Approve and schedule action for Mon, Dec 14, 09:00 AM GMT+5:30, and the supporting source quote."
                width={1080}
                height={1920}
                sizes="(min-width: 1024px) 290px, 270px"
                className="h-auto w-full transition-transform duration-300 ease-out group-hover:-translate-y-1"
              />
              <figcaption className="mt-2 text-center font-mono text-[12px] text-muted-foreground">
                Mobile draft review
              </figcaption>
            </figure>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
