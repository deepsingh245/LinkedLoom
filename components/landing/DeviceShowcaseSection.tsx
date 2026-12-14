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
              desktop, tablet, or mobile.
            </p>
          </div>
        </Reveal>

        <Reveal delay={60} className="mt-10">
          <figure className="mx-auto max-w-[1060px]">
            <Image
              src="/assets/devices-bundle-light.png"
              alt="LinkedLoom shown across MacBook Pro, iPad Pro, and iPhone in light mode: the Autopilot approval inbox and draft review drawer showing the opening lines, proposed posting slot, Approve and schedule action, and supporting source quote."
              width={1631}
              height={596}
              sizes="(min-width: 1120px) 1060px, 100vw"
              className="h-auto w-full dark:hidden"
            />
            <Image
              src="/assets/devices-bundle-dark.png"
              alt="LinkedLoom shown across MacBook Pro, iPad Pro, and iPhone in dark mode: the Autopilot approval inbox and draft review drawer showing the opening lines, proposed posting slot, Approve and schedule action, and supporting source quote."
              width={1631}
              height={596}
              sizes="(min-width: 1120px) 1060px, 100vw"
              className="hidden h-auto w-full dark:block"
            />
          </figure>
        </Reveal>
      </div>
    </section>
  );
}
