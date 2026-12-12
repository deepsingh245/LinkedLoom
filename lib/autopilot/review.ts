import type { ContentItem } from "@/types/research";
import type { Persona } from "@/types/autopilot";

/**
 * Inbox buckets. Voice samples ("Try a demo" drafts, `demo: true`) are never counted as drafts to review:
 * they can't be approved and exist only to show how a persona writes.
 */
export type InboxBucket = "pending" | "samples" | "scheduled" | "published" | "rejected";

type BucketFields = Pick<ContentItem, "approvalStatus" | "state" | "demo">;

export const isVoiceSample = (item: Pick<ContentItem, "demo">) => item.demo === true;

/** Which inbox tab an item belongs to. Approved drafts are "scheduled" until they're published. */
export function bucketOf(item: BucketFields): InboxBucket {
    if (item.approvalStatus === "rejected") return "rejected";
    if (item.approvalStatus !== "approved") return isVoiceSample(item) ? "samples" : "pending";
    return item.state === "PUBLISHED" ? "published" : "scheduled";
}

export function countBuckets(items: BucketFields[]): Record<InboxBucket, number> {
    const counts: Record<InboxBucket, number> = { pending: 0, samples: 0, scheduled: 0, published: 0, rejected: 0 };
    for (const item of items) counts[bucketOf(item)] += 1;
    return counts;
}

/** Real research drafts waiting for a decision (voice samples excluded). */
export const realPendingCount = (items: BucketFields[]) => items.filter((item) => bucketOf(item) === "pending").length;

/** Approved drafts whose publishing needs the user (couldn't confirm, missed, failed). */
export const needsAttentionCount = (items: Pick<ContentItem, "state">[]) =>
    items.filter((item) => item.state === "RECONCILIATION_REQUIRED" || item.state === "FAILED" || item.state === "MISSED").length;

/** First line of the post, for compact rows. */
export function excerptOf(item: Pick<ContentItem, "variants" | "topic">, max = 140): string {
    const text = item.variants?.linkedin?.text?.trim() || item.topic || "";
    const firstLine = text.split(/\n+/).find((line) => line.trim()) ?? "";
    return firstLine.length > max ? `${firstLine.slice(0, max - 1).trimEnd()}…` : firstLine;
}

export type AutopilotNextStep =
    | { kind: "setup" }
    | { kind: "review"; count: number }
    | { kind: "research"; personaIds: string[] }
    | { kind: "stopped" }
    | { kind: "all-paused" };

/**
 * The one action the Autopilot page leads with. Order matters: without a persona nothing else is possible;
 * waiting drafts beat new research; a stopped workspace or paused personas can't research.
 */
export function nextStep(input: {
    personas: Pick<Persona, "id" | "status">[];
    autopilotEnabled: boolean;
    realPending: number;
}): AutopilotNextStep {
    const live = input.personas.filter((persona) => persona.status !== "archived");
    if (live.length === 0) return { kind: "setup" };
    if (input.realPending > 0) return { kind: "review", count: input.realPending };
    if (!input.autopilotEnabled) return { kind: "stopped" };
    const active = live.filter((persona) => persona.status === "active");
    if (active.length === 0) return { kind: "all-paused" };
    return { kind: "research", personaIds: active.map((persona) => persona.id) };
}

/**
 * Plain-language automation state for one persona, e.g. "Research starts when you ask · Approval required".
 * Research and approval are separate on purpose: one can be automatic while the other isn't.
 */
export function personaAutomation(
    persona: Pick<Persona, "status" | "nextRunAt"> & { research: Pick<Persona["research"], "autoRun">; publishing: Pick<Persona["publishing"], "approvalMode"> },
    autopilotEnabled: boolean,
    formatDate: (date: Date) => string = (date) => date.toLocaleString(),
): { research: string; approval: string } {
    const approval = persona.publishing.approvalMode === "automatic" ? "Auto-publish on" : "Approval required";
    let research: string;
    if (persona.status === "archived") research = "Archived · no research";
    else if (persona.status === "paused") research = "Paused · no research";
    else if (!autopilotEnabled) research = "Autopilot stopped · no research";
    else if (persona.research.autoRun) research = persona.nextRunAt ? `Researches on schedule · next ${formatDate(persona.nextRunAt)}` : "Researches on schedule";
    else research = "Research starts when you ask";
    return { research, approval };
}
