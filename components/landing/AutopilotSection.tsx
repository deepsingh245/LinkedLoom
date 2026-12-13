import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { Reveal } from "./Reveal";
import { ProductShot } from "./mockups/ProductShot";

// Real screenshots and clips of the app with example data (functions/scripts/capture-landing-media.mjs).
const shot = (name: string, width: number, height: number) => ({
  light: { kind: "image" as const, src: `/landing/${name}-light.jpg`, width, height },
  dark: { kind: "image" as const, src: `/landing/${name}-dark.jpg`, width, height },
});
const clip = (theme: "light" | "dark") => ({
  kind: "video" as const, src: `/landing/approve-flow-${theme}.webm`, poster: `/landing/approve-flow-${theme}.jpg`, width: 1280, height: 800,
});

// One walkthrough of Autopilot. Product terms (persona, approval inbox, posting windows) are introduced at the step where they matter.
const STEPS = [
  {
    step: "Choose what to cover",
    title: "Set up a persona: who it writes as and what it reads.",
    text: "A persona is a writing voice with a brief: its role, the audience it writes for and the tone to use. Give it the topics to cover and avoid, the RSS feeds and sites to follow, how often to research, and a monthly credit limit.",
    points: ["Role, audience, tone and topics", "RSS feeds and websites to follow", "Research schedule and a monthly credit limit"],
    mock: (
      <ProductShot
        title="Persona studio"
        alt="The persona editor: name Founder voice, role co-founder and CEO of a B2B startup, target audience founders and product leaders, professional tone, and topics AI in products, remote teams and pricing."
        {...shot("persona", 2400, 1640)}
      />
    ),
  },
  {
    step: "Review sourced drafts",
    title: "Drafts wait in your approval inbox, with their sources.",
    text: "Autopilot reads your sources, leaves out stale links and skips ideas too close to something you've already posted. Each draft shows the sources behind it and when they were fetched. Edit it, approve it or reject it.",
    points: ["Links and fetch times on every draft", "Minimum number of sources per draft", "Near-duplicates filtered out"],
    mock: (
      <ProductShot
        title="Approval inbox"
        alt="An open draft in the approval inbox: the post text, a fact-check score of 92, the next free posting slot with an Approve and schedule button, and the sources with their supporting quotes."
        narrow
        {...shot("approval", 1152, 1800)}
      />
    ),
  },
  {
    step: "Schedule approved posts",
    title: "Approve a draft and it takes the next free slot.",
    text: "Approved drafts go into the persona's posting windows on your calendar and are published to LinkedIn exactly once. You approve every draft by default; auto-publish is an opt-in you turn on per persona. Pause a persona, or use Stop all to halt research and approvals. Posts already scheduled stay queued until you unschedule them.",
    points: ["Your posting windows and time zone", "Published once, with a run log", "Pause one persona, or stop all Autopilot"],
    mock: (
      <ProductShot
        title="Approve & schedule"
        alt="Short clip: a draft is opened, Approve and schedule is clicked, and a confirmation says it is scheduled on LinkedIn for the next free slot."
        light={clip("light")}
        dark={clip("dark")}
      />
    ),
  },
] as const;

export function AutopilotSection() {
  return (
    <section id="how-it-works" aria-labelledby="how-heading" className="scroll-mt-20 border-t border-border">
      {/* Old links to /#autopilot land here too. */}
      <span id="autopilot" className="block scroll-mt-20" aria-hidden="true" />
      <div className="mx-auto w-full max-w-[1200px] px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <Reveal className="max-w-2xl">
          <p className="text-[13px] font-medium text-teal-ink">How Autopilot works</p>
          <h2 id="how-heading" className="mt-2 text-[28px] font-semibold leading-tight sm:text-[34px]">
            From your sources to a scheduled post, in three steps.
          </h2>
          <p className="mt-4 max-w-[65ch] text-[16px] leading-relaxed text-muted-foreground">
            Autopilot does the reading and the first draft. What gets posted, and when, stays your decision.
          </p>
          <ol className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-2 text-[14px] font-medium" aria-label="Steps">
            {STEPS.map((item, i) => (
              <li key={item.step} className="flex items-center gap-2">
                <span className="rounded-lg border border-border bg-card px-2.5 py-1">
                  <span className="mr-1.5 font-mono text-[12px] text-muted-foreground">{i + 1}</span>{item.step}
                </span>
                {i < STEPS.length - 1 && <span aria-hidden="true" className="text-muted-foreground">→</span>}
              </li>
            ))}
          </ol>
        </Reveal>

        <div className="mt-14 space-y-20 lg:mt-20 lg:space-y-28">
          {STEPS.map((block, i) => (
            <Reveal key={block.title}>
              <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-16">
                <div className={cn("lg:col-span-5", i % 2 === 1 && "lg:order-2")}>
                  <p className="font-mono text-[12px] text-muted-foreground">
                    Step {i + 1} · {block.step}
                  </p>
                  <h3 className="mt-3 text-[22px] font-semibold leading-snug sm:text-[26px]">{block.title}</h3>
                  <p className="mt-4 max-w-[65ch] text-[16px] leading-relaxed text-muted-foreground">{block.text}</p>
                  <ul className="mt-6 space-y-2.5">
                    {block.points.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-[15px]">
                        <Check className="mt-0.5 size-4 shrink-0 text-teal-ink" aria-hidden="true" />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className={cn("lg:col-span-7", i % 2 === 1 && "lg:order-1")}>{block.mock}</div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
