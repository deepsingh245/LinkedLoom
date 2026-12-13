import { ArrowDown, ArrowRight, Quote, ShieldCheck } from "lucide-react";
import { Reveal } from "./Reveal";
import { SAMPLE_STORY } from "./sample-story";

/**
 * Priority 4: A compact, immediately readable Source quote -> LinkedIn draft example
 * so visitors can judge both the writing voice and the factual grounding at a glance.
 */
export function OutputExampleSection() {
  return (
    <section
      aria-labelledby="output-example-heading"
      className="border-t border-border bg-card/40"
    >
      <div className="mx-auto w-full max-w-[1200px] px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <Reveal className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[13px] font-medium text-teal-ink">Sample output</p>
            <h2 id="output-example-heading" className="mt-1.5 text-[24px] font-semibold leading-tight sm:text-[28px]">
              From a verified source quote to a LinkedIn draft.
            </h2>
          </div>
          <span className="inline-flex w-fit items-center rounded-md border border-teal-ink/30 bg-teal-wash px-2 py-0.5 font-mono text-[11.5px] font-medium text-teal-ink">
            Sample · Source → Draft
          </span>
        </Reveal>

        <div className="mt-8 grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.25fr)] lg:gap-5">
          {/* Source quote */}
          <Reveal delay={0} className="flex">
            <article className="flex w-full flex-col justify-between rounded-[18px] border border-border bg-card p-5 transition-colors duration-200 hover:border-teal-ink/40 sm:p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-teal-ink">
                    <Quote className="size-3.5" aria-hidden="true" />
                    Source quote
                  </span>
                  <span className="font-mono text-[11.5px] text-muted-foreground">
                    {SAMPLE_STORY.source.domain}
                  </span>
                </div>

                <h3 className="mt-3 text-[15px] font-semibold text-foreground">
                  {SAMPLE_STORY.source.title}
                </h3>

                <blockquote className="mt-3 rounded-r-xl border-l-2 border-teal-ink bg-teal-wash/60 px-4 py-3 text-[14.5px] leading-relaxed text-foreground">
                  “{SAMPLE_STORY.source.quote}”
                </blockquote>
              </div>

              <p className="mt-4 border-t border-border pt-3 font-mono text-[11.5px] text-muted-foreground">
                Fetched {SAMPLE_STORY.source.fetchedAt} · Claim checked before drafting
              </p>
            </article>
          </Reveal>

          {/* Connector */}
          <Reveal delay={90} className="flex items-center justify-center py-1 lg:py-0">
            <span
              aria-hidden="true"
              className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-teal-ink"
            >
              <ArrowDown className="size-4 lg:hidden" />
              <ArrowRight className="hidden size-4 lg:block" />
            </span>
          </Reveal>

          {/* LinkedIn draft */}
          <Reveal delay={160} className="flex">
            <article className="flex w-full flex-col justify-between rounded-[18px] border border-border bg-card p-5 transition-colors duration-200 hover:border-teal-ink/40 sm:p-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-teal-wash text-[12px] font-semibold text-teal-ink">
                      {SAMPLE_STORY.authorInitials}
                    </span>
                    <div className="leading-tight">
                      <p className="text-[13.5px] font-semibold">{SAMPLE_STORY.authorName}</p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {SAMPLE_STORY.persona} · LinkedIn draft
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-md border border-teal-ink/30 bg-teal-wash px-2 py-0.5 text-[11.5px] font-medium text-teal-ink">
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    Fact-checked · {SAMPLE_STORY.qualityScore}/100
                  </span>
                </div>

                <div className="mt-4 space-y-2.5 text-[14.5px] leading-relaxed text-foreground">
                  <p>We shipped three AI features last quarter. Only one stuck.</p>
                  <p>
                    The one people kept using did a single boring job well: it drafted the first reply to a
                    support ticket and showed where each fact came from.
                  </p>
                  <p className="text-muted-foreground">
                    The two that faded tried to be clever. Nobody could tell when to trust them.
                  </p>
                  <p>
                    If you&apos;re adding AI to a product this year, start with the most repetitive task your
                    users already do, and show your sources.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[12px] text-muted-foreground">
                <span>Backed by 1+ verified quotes</span>
                <a
                  href="#sample-demo"
                  className="group inline-flex items-center gap-1 font-medium text-teal-ink underline-offset-4 hover:underline"
                >
                  Walk through this draft
                  <span aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-0.5">→</span>
                </a>
              </div>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
