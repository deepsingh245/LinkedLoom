import type { Metadata } from "next";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { MotionProvider } from "@/components/landing/MotionProvider";
import { Hero } from "@/components/landing/Hero";
import { OutputExampleSection } from "@/components/landing/OutputExampleSection";
import { SampleDraftDemo } from "@/components/landing/SampleDraftDemo";
import { AutopilotSection } from "@/components/landing/AutopilotSection";
import { FeatureBento } from "@/components/landing/FeatureBento";
import { DeviceShowcaseSection } from "@/components/landing/DeviceShowcaseSection";
import { WatchDemoSection } from "@/components/landing/WatchDemoSection";
import { ControlSection } from "@/components/landing/ControlSection";
import { Faq } from "@/components/landing/Faq";
import { FinalCta } from "@/components/landing/FinalCta";
import { SiteFooter } from "@/components/landing/SiteFooter";

const description =
  "LinkedLoom researches the sources you choose, drafts sourced posts in your voice for LinkedIn, X, and Reddit, and schedules the ones you approve. Approval is on by default.";

export const metadata: Metadata = {
  title: { absolute: "LinkedLoom – Researched social posts, scheduled when you approve" },
  description,
  openGraph: {
    title: "LinkedLoom",
    description,
    type: "website",
  },
};

export default function Home() {
  return (
    <MotionProvider>
      <div className="brand-surface flex min-h-screen flex-col bg-background text-foreground">
        <SiteHeader />
        <main id="main" className="flex-1">
          <Hero />
          <OutputExampleSection />
          <SampleDraftDemo />
          {/* One walkthrough (it also answers the old #autopilot anchor). */}
          <AutopilotSection />
          <DeviceShowcaseSection />
          <FeatureBento />
          <WatchDemoSection />
          <ControlSection />
          <Faq />
          <FinalCta />
        </main>
        <SiteFooter />
      </div>
    </MotionProvider>
  );
}
