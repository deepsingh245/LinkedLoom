import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FirebaseModeBanner } from "@/components/features/autopilot/FirebaseModeBanner";

// Sub-routes (new, studio, ai, credits, [personaId]) set their own titles. A layout title resets the root template
// for its children, so restate it here. /autopilot itself gets "Autopilot | LinkedLoom" from the root template.
export const metadata: Metadata = { title: { default: "Autopilot", template: "%s | LinkedLoom" } };

// AI Autopilot is behind a feature flag until it's ready for users.
export default function AutopilotLayout({ children }: { children: React.ReactNode }) {
    if (process.env.NEXT_PUBLIC_AUTOPILOT_ENABLED !== "true") notFound();
    return (
        <>
            <FirebaseModeBanner />
            {children}
        </>
    );
}
