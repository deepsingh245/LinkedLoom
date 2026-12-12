import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { CONTACT_EMAIL } from "@/lib/contact";
import { PublicContactForm } from "./PublicContactForm";

export const metadata: Metadata = {
    title: "Contact us | LinkedLoom",
    description: "Questions, help with your account, billing or feedback: send the LinkedLoom team a message.",
};

export default function ContactPage() {
    return (
        <div className="brand-surface flex min-h-screen flex-col bg-background text-foreground">
            <SiteHeader />
            <main id="main" className="flex-1">
                <div className="mx-auto grid w-full max-w-[1100px] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:px-8">
                    <div className="lg:col-span-4">
                        <h1 className="text-[34px] font-semibold leading-tight sm:text-[40px]">Contact us</h1>
                        <p className="mt-4 text-[16px] leading-relaxed text-muted-foreground">
                            Questions about LinkedLoom, help with your account, billing or feedback. Send us a message and we&apos;ll reply by email, usually within two working days.
                        </p>
                        <p className="mt-6 text-[14px] text-muted-foreground">
                            Prefer email? Write to{" "}
                            <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-teal-ink underline underline-offset-2">{CONTACT_EMAIL}</a>.
                        </p>
                    </div>
                    <div className="rounded-[18px] border border-border bg-card p-5 sm:p-8 lg:col-span-8">
                        {/* Reads ?topic= (e.g. account-deletion); useSearchParams needs a Suspense boundary at build time. */}
                        <Suspense fallback={null}>
                            <PublicContactForm />
                        </Suspense>
                    </div>
                </div>
            </main>
            <SiteFooter />
        </div>
    );
}
