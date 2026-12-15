import { parse } from "../shared/callable";
import { isValidTimeZone, personaInputSchema, type PersonaInput } from "../autopilot/schema";
import type { AskPendingDraft } from "./turn";

/**
 * Turns the fields collected in chat into a full PersonaInput: safe defaults (manual approval, automatic research off),
 * validated by the same schema as the persona editor. Shared by the guided flow and the assistant's createPersona tool.
 */
export function buildPersonaPayload(draft: AskPendingDraft, fallbackTimezone?: string): PersonaInput {
    const timezone = draft.timezone && isValidTimeZone(draft.timezone)
        ? draft.timezone
        : fallbackTimezone && isValidTimeZone(fallbackTimezone)
            ? fallbackTimezone
            : "UTC";

    return parse(personaInputSchema, {
        name: draft.name,
        ...(draft.description ? { description: draft.description } : {}),
        identity: {
            role: draft.role,
            targetAudience: draft.targetAudience,
            tone: draft.tone ?? "professional",
            language: draft.language ?? "English",
            ...(draft.customInstructions ? { customInstructions: draft.customInstructions } : {}),
        },
        research: {
            topics: draft.topics ?? [],
            keywords: draft.keywords ?? [],
            excludedTopics: draft.excludedTopics ?? [],
            feedUrls: draft.feedUrls ?? [],
            freshnessHours: draft.freshnessHours ?? 48,
            minSourceCount: draft.minSourceCount ?? 2,
            webSearch: draft.webSearch ?? false,
            // Inactive chat drafts always keep automatic research off.
            autoRun: false,
        },
        publishing: {
            accountIds: ["linkedin"],
            postsPerDay: draft.postsPerDay ?? 1,
            timezone,
            postingWindows: draft.postingWindows?.length ? draft.postingWindows : [{ start: "09:00", end: "11:00" }],
            approvalMode: "manual",
            allowImages: draft.allowImages ?? false,
        },
        ai: {
            ...(draft.connectionId ? { connectionId: draft.connectionId } : {}),
            modelProfile: draft.modelProfile ?? "balanced",
            monthlyCreditLimit: draft.monthlyCreditLimit ?? 1000,
        },
    });
}
