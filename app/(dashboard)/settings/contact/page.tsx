"use client";

import { Suspense } from "react";
import { useRouter } from "@/lib/use-router";
import { Button } from "@/components/ui/button";
import { requestStarterReplay } from "@/lib/starter-helper";
import { requestOpenAskLinkedLoom } from "@/components/features/ask-linkedloom/AskLinkedLoomPanel";
import { useSearchParams } from "next/navigation";
import { ContactForm } from "@/components/contact/ContactForm";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/components/providers/auth-provider";
import { isContactTopic } from "@/lib/schemas/contact";
import { CONTACT_EMAIL } from "@/lib/contact";
import { Routes } from "@/lib/routes";

export default function HelpContactPage() {
    // Reads ?topic= (e.g. account-deletion from Profile); useSearchParams needs a Suspense boundary at build time.
    return (
        <Suspense fallback={null}>
            <HelpContactContent />
        </Suspense>
    );
}

function HelpContactContent() {
    const { user, profile } = useAuth();
    const router = useRouter();
    const requested = useSearchParams().get("topic");
    const topic = isContactTopic(requested) ? requested : undefined;

    return (
        <div className="space-y-6 text-foreground">
            <header>
                <h1 className="text-[26px] font-semibold tracking-[-0.04em] sm:text-[30px]">Help &amp; contact</h1>
                <p className="mt-1 max-w-[65ch] text-sm text-muted-foreground">
                    {topic === "account-deletion"
                        ? "Tell us you'd like your account deleted. We'll confirm from your sign-in email, then delete your account and its data as described in the Privacy Policy."
                        : "Questions, problems or feedback: send the LinkedLoom team a message and we'll reply by email, usually within two working days."}
                </p>
            </header>
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5">
                <div>
                    <h2 className="text-sm font-semibold">Ask LinkedLoom</h2>
                    <p className="mt-1 text-sm text-muted-foreground">Ask product questions or set up a paused Autopilot draft through chat.</p>
                </div>
                <Button type="button" variant="outline" onClick={() => requestOpenAskLinkedLoom()}>Ask LinkedLoom</Button>
            </div>
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5">
                <div>
                    <h2 className="text-sm font-semibold">Starter guide</h2>
                    <p className="mt-1 text-sm text-muted-foreground">A short tour of the controls for writing and managing posts.</p>
                </div>
                <Button type="button" variant="outline" onClick={() => { requestStarterReplay(); router.push(Routes.DASHBOARD); }}>Start guide</Button>
            </div>
            <Card className="rounded-2xl border-border bg-card shadow-none">
                <CardContent className="p-5 sm:p-6">
                    <ContactForm
                        page={Routes.SETTINGS_CONTACT}
                        topic={topic}
                        defaults={{ name: profile?.displayName || user?.displayName, email: user?.email || profile?.email }}
                    />
                </CardContent>
            </Card>
            <p className="text-xs text-muted-foreground">
                You can also email <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-primary underline underline-offset-2">{CONTACT_EMAIL}</a>.
            </p>
        </div>
    );
}
