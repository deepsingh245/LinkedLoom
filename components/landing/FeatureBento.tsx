import Image from "next/image";
import { Reveal } from "./Reveal";
import { SocialPostPreview } from "./SocialPostPreview";
import { SAMPLE_STORY } from "./sample-story";
import { cn } from "@/lib/utils";

interface BentoTileProps {
  title: string;
  text: string;
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

function BentoTile({ title, text, children, className, delay = 0 }: BentoTileProps) {
  return (
    <Reveal
      delay={delay}
      className={cn(
        "group flex flex-col justify-between overflow-hidden rounded-[18px] border border-border bg-card transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-teal-ink/40 hover:shadow-[0_1px_2px_rgba(32,36,43,0.04),0_12px_28px_-14px_rgba(32,36,43,0.12)] dark:hover:shadow-none",
        className
      )}
    >
      <div className="flex-1 bg-muted/50 p-4">{children}</div>
      <div className="border-t border-border p-5">
        <h3 className="text-[17px] font-medium">{title}</h3>
        <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted-foreground">{text}</p>
      </div>
    </Reveal>
  );
}

interface BentoShotProps {
  lightSrc: string;
  darkSrc: string;
  alt: string;
  width: number;
  height: number;
  sizes: string;
}

function BentoShot({ lightSrc, darkSrc, alt, width, height, sizes }: BentoShotProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background">
      <Image src={lightSrc} alt={alt} width={width} height={height} sizes={sizes} className="h-auto w-full object-cover dark:hidden" />
      <Image src={darkSrc} alt={alt} width={width} height={height} sizes={sizes} className="hidden h-auto w-full object-cover dark:block" />
    </div>
  );
}

/** Content studio highlights alongside Autopilot, backed by real workspace captures and interactive platform previews. */
export function FeatureBento() {
  return (
    <section aria-labelledby="studio-heading" className="border-t border-border py-20 sm:py-28">
      <div className="mx-auto max-w-[1160px] px-6 sm:px-8">
        <Reveal>
          <p className="text-[13px] font-medium text-teal-ink">Plus Content Studio</p>
          <h2 id="studio-heading" className="mt-3 max-w-[26ch] text-[30px] font-semibold leading-tight sm:text-[38px]">
            When you want to write it yourself.
          </h2>
          <p className="mt-4 max-w-[60ch] text-[16px] leading-relaxed text-muted-foreground">
            Autopilot runs your recurring topics. Content Studio is there for the one-off post from your own notes,
            complete with multi-platform previews, media, calendar, and analytics.
          </p>
        </Reveal>

        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-6">
          <BentoTile
            delay={0}
            className="lg:col-span-3"
            title="Write with AI, in your tone"
            text="Start from an idea or rough notes, choose a tone, then edit the draft yourself before it goes anywhere."
          >
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-[12px]">
                <span className="font-medium text-foreground">Founder voice</span>
                <span className="inline-flex gap-1.5 text-[11px] font-medium text-teal-ink">
                  <span className="rounded-md bg-teal-wash px-1.5 py-0.5">Professional</span>
                  <span className="rounded-md border border-border px-1.5 py-0.5 text-muted-foreground">Casual</span>
                  <span className="rounded-md border border-border px-1.5 py-0.5 text-muted-foreground">Storytelling</span>
                </span>
              </div>
              <BentoShot
                lightSrc="/assets/bento-writer-light.jpg"
                darkSrc="/assets/bento-writer-dark.jpg"
                alt="Content Studio post editor showing drafted copy inside the Post text editor"
                width={1080}
                height={800}
                sizes="(min-width: 1024px) 520px, 100vw"
              />
            </div>
          </BentoTile>

          <BentoTile
            delay={70}
            className="lg:col-span-3"
            title="Preview & approve across platforms"
            text="Switch between LinkedIn, X, and Reddit formatting to check hooks and structure, then approve them together."
          >
            <SocialPostPreview compact content={SAMPLE_STORY.draftText} />
          </BentoTile>

          <BentoTile
            delay={120}
            className="lg:col-span-2"
            title="Schedule on a calendar"
            text="Plan the month across time zones. Due posts publish on schedule without manual juggling."
          >
            <BentoShot
              lightSrc="/assets/bento-calendar-light.jpg"
              darkSrc="/assets/bento-calendar-dark.jpg"
              alt="LinkedLoom monthly content calendar showing December 2026 and a post scheduled for 9:30 AM"
              width={1960}
              height={940}
              sizes="(min-width: 1024px) 340px, 100vw"
            />
          </BentoTile>

          <BentoTile
            delay={170}
            className="lg:col-span-2"
            title="See what lands"
            text="Track views, interactions, and engagement rates for your published posts, so you know what resonates."
          >
            <BentoShot
              lightSrc="/assets/bento-analytics-light.jpg"
              darkSrc="/assets/bento-analytics-dark.jpg"
              alt="LinkedLoom Analytics dashboard showing 1,240 views, 60 interactions, 4.8% engagement rate, and trend chart"
              width={1960}
              height={1000}
              sizes="(min-width: 1024px) 340px, 100vw"
            />
          </BentoTile>

          <BentoTile
            delay={220}
            className="lg:col-span-2"
            title="Add an image"
            text="Generate tailored visual assets with AI from your post context, or upload your own image up to 5 MB."
          >
            <BentoShot
              lightSrc="/assets/bento-image-light.jpg"
              darkSrc="/assets/bento-image-dark.jpg"
              alt="Content Studio Add image panel with Upload image, Generate with AI prompt, and Enhance controls"
              width={960}
              height={820}
              sizes="(min-width: 1024px) 340px, 100vw"
            />
          </BentoTile>
        </div>
      </div>
    </section>
  );
}
