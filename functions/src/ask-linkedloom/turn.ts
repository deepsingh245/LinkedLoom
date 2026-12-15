import { onCall, HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { parse, requireUid } from "../shared/callable";
import { enforceRateLimit } from "../shared/rate-limit";
import { MODEL_PROFILES, PERSONA_LIMITS, TONES } from "../autopilot/limits";
import { assertWorkspaceAccess, createPersonaInWorkspace } from "../autopilot/personas";
import { isValidTimeZone, type PersonaInput } from "../autopilot/schema";
import { buildPersonaPayload } from "./persona-draft";
import { workspaceRef, writeAudit } from "../autopilot/workspace";
import { isMockEnabled } from "../ai-core/providers/mock";
import { answerCuratedFaq } from "./faq";
import {
    confirmBucket, createLiveDriver, looksLikeSecret, newTurnId, pendingToolName, resolvePendingAction, runAssistantTurn, SECRET_LINKS, SECRET_REPLY,
    type ConfirmResponse,
} from "./assistant";
import { createToolDeps } from "./tools/deps";
import type { MutatedDomain } from "./tools/types";
import type { PublicPendingAction } from "./sessions";
import {
    resolveAskExtractor,
    type AskDraftPatch,
    type AskExtractor,
    type AskRequiredField,
} from "./extractor";

const REQUIRED_ORDER: AskRequiredField[] = ["name", "role", "targetAudience", "topics"];

const FIELD_PROMPTS: Record<AskRequiredField, string> = {
    name: "What would you like to name this persona? (For example: Founder voice)",
    role: "What role should this persona write from? (For example: Co-founder of a B2B SaaS startup)",
    targetAudience: "Who is the target audience for these LinkedIn posts? (For example: Startup founders and engineering leads)",
    topics: "Which topics should it research and write about? (Give one or more topics, separated by commas)",
};

const pendingDraftSchema = z
    .object({
        name: z.string().max(120).optional(),
        description: z.string().max(400).optional(),
        role: z.string().max(200).optional(),
        targetAudience: z.string().max(400).optional(),
        tone: z.enum(TONES).optional(),
        language: z.string().max(40).optional(),
        customInstructions: z.string().max(2000).optional(),
        topics: z.array(z.string().max(80)).max(25).optional(),
        keywords: z.array(z.string().max(80)).max(35).optional(),
        excludedTopics: z.array(z.string().max(80)).max(25).optional(),
        feedUrls: z.array(z.string().max(2048)).max(25).optional(),
        freshnessHours: z.number().int().optional(),
        minSourceCount: z.number().int().optional(),
        webSearch: z.boolean().optional(),
        postsPerDay: z.number().int().optional(),
        timezone: z.string().max(80).optional(),
        postingWindows: z.array(z.object({ start: z.string(), end: z.string() })).max(10).optional(),
        allowImages: z.boolean().optional(),
        modelProfile: z.enum(MODEL_PROFILES).optional(),
        monthlyCreditLimit: z.number().int().optional(),
        connectionId: z.string().max(128).optional(),
        connectionHint: z.string().max(120).optional(),
    })
    .strict();

export type AskPendingDraft = z.infer<typeof pendingDraftSchema>;

export const askTurnRequestSchema = z
    .object({
        workspaceId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/).nullish().transform((v) => v ?? undefined),
        message: z.string().trim().min(1, { message: "Please enter a message." }).max(2000),
        pendingDraft: pendingDraftSchema.nullish().transform((v) => v ?? null),
        timezone: z.string().trim().max(80).nullish().transform((v) => v ?? undefined),
        idempotencyKey: z.string().trim().min(8).max(128).regex(/^[A-Za-z0-9_-]+$/).nullish().transform((v) => v ?? undefined),
        /** Conversation id from an earlier reply (assistant engine). Unknown or expired ids start a new conversation. */
        // The Firebase SDK sends an unset field as null, so null means "not given".
        sessionId: z.string().trim().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/).nullish().transform((v) => v ?? undefined),
        /** The app has Autopilot switched on (NEXT_PUBLIC_AUTOPILOT_ENABLED). Without it the assistant does not offer Autopilot actions. */
        autopilotAvailable: z.boolean().nullish().transform((v) => v ?? undefined),
    })
    .strict();

export type AskTurnRequest = z.infer<typeof askTurnRequestSchema>;

export interface WorkspacePersonaSummary {
    id: string;
    name: string;
    status: string;
}

export interface WorkspaceConnectionSummary {
    id: string;
    label: string;
    provider: string;
    status: string;
}

export interface AskTurnResponse {
    kind: "help" | "question" | "created" | "cancelled" | "answer" | "confirm" | "done";
    reply: string;
    pendingDraft: AskPendingDraft | null;
    missingFields: AskRequiredField[];
    links?: Array<{ label: string; href: string }>;
    draftId?: string;
    draftName?: string;
    draftStatus?: "paused";
    deduplicated?: boolean;
    adapter: "live_ai" | "local_adapter";
    /** Assistant engine only. */
    sessionId?: string;
    pendingAction?: PublicPendingAction;
    mutatedDomains?: MutatedDomain[];
}

export interface AskTurnDeps {
    extractor: AskExtractor;
    loadWorkspaceOptions: (workspaceId: string) => Promise<{
        personas: WorkspacePersonaSummary[];
        connections: WorkspaceConnectionSummary[];
    }>;
    createDraft: (params: {
        uid: string;
        workspaceId: string;
        input: PersonaInput;
        idempotencyKey?: string;
    }) => Promise<{ id: string; status: "paused"; deduplicated: boolean }>;
}

function mergeDraft(current: AskPendingDraft | null, patch: AskDraftPatch): AskPendingDraft {
    const base: AskPendingDraft = { ...(current ?? {}) };
    if (patch.name !== undefined) base.name = patch.name;
    if (patch.description !== undefined) base.description = patch.description;
    if (patch.role !== undefined) base.role = patch.role;
    if (patch.targetAudience !== undefined) base.targetAudience = patch.targetAudience;
    if (patch.tone !== undefined) base.tone = patch.tone;
    if (patch.language !== undefined) base.language = patch.language;
    if (patch.customInstructions !== undefined) base.customInstructions = patch.customInstructions;
    if (patch.topics !== undefined) base.topics = patch.topics;
    if (patch.keywords !== undefined) base.keywords = patch.keywords;
    if (patch.excludedTopics !== undefined) base.excludedTopics = patch.excludedTopics;
    if (patch.feedUrls !== undefined) base.feedUrls = patch.feedUrls;
    if (patch.freshnessHours !== undefined) base.freshnessHours = patch.freshnessHours;
    if (patch.minSourceCount !== undefined) base.minSourceCount = patch.minSourceCount;
    if (patch.webSearch !== undefined) base.webSearch = patch.webSearch;
    if (patch.postsPerDay !== undefined) base.postsPerDay = patch.postsPerDay;
    if (patch.timezone !== undefined) base.timezone = patch.timezone;
    if (patch.postingWindows !== undefined) base.postingWindows = patch.postingWindows;
    if (patch.allowImages !== undefined) base.allowImages = patch.allowImages;
    if (patch.modelProfile !== undefined) base.modelProfile = patch.modelProfile;
    if (patch.monthlyCreditLimit !== undefined) base.monthlyCreditLimit = patch.monthlyCreditLimit;
    if (patch.useManagedCredits) {
        delete base.connectionId;
        delete base.connectionHint;
    } else if (patch.connectionHint !== undefined) {
        base.connectionHint = patch.connectionHint;
        delete base.connectionId;
    }
    return base;
}

function computeMissingFields(draft: AskPendingDraft): AskRequiredField[] {
    const missing: AskRequiredField[] = [];
    if (!draft.name?.trim()) missing.push("name");
    if (!draft.role?.trim()) missing.push("role");
    if (!draft.targetAudience?.trim()) missing.push("targetAudience");
    if (!draft.topics || draft.topics.length === 0) missing.push("topics");
    return missing;
}

function validatePartialFields(draft: AskPendingDraft): { field?: AskRequiredField; badKey?: keyof AskPendingDraft; error?: string } {
    if (draft.name && draft.name.trim().length > PERSONA_LIMITS.nameMax) {
        return { field: "name", badKey: "name", error: `Persona name must be at most ${PERSONA_LIMITS.nameMax} characters.` };
    }
    if (draft.role && draft.role.trim().length > PERSONA_LIMITS.roleMax) {
        return { field: "role", badKey: "role", error: `Role must be at most ${PERSONA_LIMITS.roleMax} characters.` };
    }
    if (draft.targetAudience && draft.targetAudience.trim().length > PERSONA_LIMITS.audienceMax) {
        return { field: "targetAudience", badKey: "targetAudience", error: `Target audience must be at most ${PERSONA_LIMITS.audienceMax} characters.` };
    }
    if (draft.topics?.some((t) => t.trim().length > PERSONA_LIMITS.tagMax)) {
        return { field: "topics", badKey: "topics", error: `Each topic must be at most ${PERSONA_LIMITS.tagMax} characters.` };
    }
    if (draft.language && (draft.language.trim().length < 2 || draft.language.trim().length > 35)) {
        return { badKey: "language", error: "Language must be between 2 and 35 characters." };
    }
    if (draft.postsPerDay !== undefined && (draft.postsPerDay < 1 || draft.postsPerDay > PERSONA_LIMITS.postsPerDayMax)) {
        return { badKey: "postsPerDay", error: `Posts per day must be between 1 and ${PERSONA_LIMITS.postsPerDayMax}.` };
    }
    if (draft.postingWindows?.length) {
        const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
        const badWindow = draft.postingWindows.find((w) => !timeRe.test(w.start) || !timeRe.test(w.end) || w.start >= w.end);
        if (badWindow) {
            return { badKey: "postingWindows", error: "Posting windows must use HH:mm format with start before end (e.g. 09:00-11:00)." };
        }
    }
    if (draft.feedUrls?.length) {
        const bad = draft.feedUrls.find((u) => {
            try {
                return new URL(u).protocol !== "https:";
            } catch {
                return true;
            }
        });
        if (bad) return { badKey: "feedUrls", error: `Feed URL "${bad}" must be a valid https:// URL.` };
    }
    if (draft.timezone && !isValidTimeZone(draft.timezone)) {
        return { badKey: "timezone", error: `Time zone "${draft.timezone}" is not recognized. Try an IANA time zone like America/New_York or UTC.` };
    }
    return {};
}

function resolveConnectionChoice(
    draft: AskPendingDraft,
    activeConnections: WorkspaceConnectionSummary[]
): { status: "ok" | "missing" | "ambiguous"; message?: string; matches?: WorkspaceConnectionSummary[] } {
    if (draft.connectionId) {
        const stillActive = activeConnections.find((c) => c.id === draft.connectionId);
        if (!stillActive) {
            return {
                status: "missing",
                message: "That AI key is no longer active in this workspace. Add an active key under AI keys, or say 'use managed credits' to continue.",
            };
        }
        return { status: "ok" };
    }

    if (!draft.connectionHint) return { status: "ok" };
    const hint = draft.connectionHint.toLowerCase();

    const matches = activeConnections.filter(
        (c) => c.label.toLowerCase().includes(hint) || c.provider.toLowerCase().includes(hint)
    );

    if (matches.length === 0) {
        return {
            status: "missing",
            message: activeConnections.length
                ? `I couldn't find an active AI key matching "${draft.connectionHint}". Available keys: ${activeConnections.map((c) => `${c.label} (${c.provider})`).join(", ")}. Which one should I use, or should I use LinkedLoom managed credits?`
                : `No active BYOK AI key matching "${draft.connectionHint}" is saved in this workspace. You can add one in AI keys, or tell me to use LinkedLoom managed credits instead.`,
        };
    }

    if (matches.length > 1) {
        const exact = matches.filter((c) => c.label.toLowerCase() === hint);
        if (exact.length === 1) {
            draft.connectionId = exact[0].id;
            delete draft.connectionHint;
            return { status: "ok" };
        }
        return {
            status: "ambiguous",
            matches,
            message: `Multiple saved AI keys match "${draft.connectionHint}": ${matches.map((c) => `${c.label} (${c.provider})`).join(", ")}. Which one would you like to use?`,
        };
    }

    draft.connectionId = matches[0].id;
    delete draft.connectionHint;
    return { status: "ok" };
}

export async function processAskTurn(
    deps: AskTurnDeps,
    params: { uid: string; workspaceId: string; request: AskTurnRequest }
): Promise<AskTurnResponse> {
    const { uid, workspaceId, request } = params;
    const { personas, connections } = await deps.loadWorkspaceOptions(workspaceId);
    const activeConnections = connections.filter((c) => c.status === "active");
    const activeOrPausedPersonas = personas.filter((p) => p.status === "active" || p.status === "paused");

    const currentMissing = request.pendingDraft ? computeMissingFields(request.pendingDraft) : [];
    const nextMissingField = REQUIRED_ORDER.find((f) => currentMissing.includes(f)) ?? null;

    const proposal = await deps.extractor.extract({
        message: request.message,
        pendingDraft: request.pendingDraft,
        nextMissingField,
        availableConnections: activeConnections.map((c) => ({ id: c.id, label: c.label, provider: c.provider })),
    });

    if (proposal.intent === "cancel") {
        return {
            kind: "cancelled",
            reply: request.pendingDraft
                ? "Cancelled your unfinished Autopilot draft. Nothing was saved."
                : "No unfinished Autopilot draft is open right now.",
            pendingDraft: null,
            missingFields: [],
            adapter: deps.extractor.adapter,
        };
    }

    if (proposal.intent === "help_question") {
        const faq = answerCuratedFaq(request.message, proposal.helpTopic);
        const keptMissing = request.pendingDraft ? computeMissingFields(request.pendingDraft) : [];
        const reminder =
            request.pendingDraft && keptMissing.length > 0
                ? `\n\nYour unfinished Autopilot draft is still saved here—next up: ${FIELD_PROMPTS[keptMissing[0]]}`
                : "";
        return {
            kind: "help",
            reply: `${faq.answer}${reminder}`,
            pendingDraft: request.pendingDraft,
            missingFields: keptMissing,
            links: faq.links,
            adapter: deps.extractor.adapter,
        };
    }

    // Create / Guided create flow
    if (activeOrPausedPersonas.length >= PERSONA_LIMITS.personasPerWorkspace) {
        return {
            kind: "question",
            reply: `Your workspace already has ${PERSONA_LIMITS.personasPerWorkspace} personas (the maximum). Archive an existing persona on the Autopilot page before creating a new one.`,
            pendingDraft: request.pendingDraft,
            missingFields: currentMissing,
            links: [{ label: "Manage personas", href: "/autopilot" }],
            adapter: deps.extractor.adapter,
        };
    }

    const merged = mergeDraft(request.pendingDraft, proposal.fields);
    const partialCheck = validatePartialFields(merged);
    if (partialCheck.error) {
        if (partialCheck.badKey) delete merged[partialCheck.badKey];
        const remaining = computeMissingFields(merged);
        return {
            kind: "question",
            reply: `${partialCheck.error} ${partialCheck.field ? FIELD_PROMPTS[partialCheck.field] : "Please share an updated value."}`,
            pendingDraft: merged,
            missingFields: remaining,
            adapter: deps.extractor.adapter,
        };
    }

    const connCheck = resolveConnectionChoice(merged, activeConnections);
    if (connCheck.status !== "ok") {
        return {
            kind: "question",
            reply: connCheck.message!,
            pendingDraft: merged,
            missingFields: computeMissingFields(merged),
            ...(connCheck.status === "missing" ? { links: [{ label: "Open AI keys", href: "/settings/ai-keys" }] } : {}),
            adapter: deps.extractor.adapter,
        };
    }

    const missing = computeMissingFields(merged);
    if (missing.length > 0) {
        const nextField = missing[0];
        const summaryParts: string[] = [];
        if (merged.name) summaryParts.push(`name "${merged.name}"`);
        if (merged.role) summaryParts.push(`role "${merged.role}"`);
        if (merged.targetAudience) summaryParts.push(`audience "${merged.targetAudience}"`);
        if (merged.topics?.length) summaryParts.push(`topics (${merged.topics.join(", ")})`);

        const prefix =
            summaryParts.length > 0
                ? `Got it (${summaryParts.join(", ")}). `
                : "Sure—let's set up a paused Autopilot draft together. ";

        return {
            kind: "question",
            reply: `${prefix}${FIELD_PROMPTS[nextField]}`,
            pendingDraft: merged,
            missingFields: missing,
            adapter: deps.extractor.adapter,
        };
    }

    // All required fields are present and valid: validate full PersonaInput & persist inactive draft.
    const personaInput = buildPersonaPayload(merged, request.timezone);
    const created = await deps.createDraft({
        uid,
        workspaceId,
        input: personaInput,
        idempotencyKey: request.idempotencyKey,
    });

    return {
        kind: "created",
        reply: `Created inactive Autopilot draft "${personaInput.name}" (paused, manual approval). Opening its editor now.`,
        pendingDraft: null,
        missingFields: [],
        draftId: created.id,
        draftName: personaInput.name,
        draftStatus: "paused",
        deduplicated: created.deduplicated,
        links: [{ label: "Open in editor", href: `/autopilot/${created.id}` }],
        adapter: deps.extractor.adapter,
    };
}

async function defaultLoadWorkspaceOptions(workspaceId: string) {
    const ws = workspaceRef(workspaceId);
    const [personasSnap, connsSnap] = await Promise.all([
        ws.collection("personas").get(),
        ws.collection("aiConnections").get(),
    ]);
    return {
        personas: personasSnap.docs.map((d) => ({
            id: d.id,
            name: String(d.data().name ?? ""),
            status: String(d.data().status ?? "active"),
        })),
        connections: connsSnap.docs.map((d) => ({
            id: d.id,
            label: String(d.data().label ?? ""),
            provider: String(d.data().provider ?? ""),
            status: String(d.data().status ?? "active"),
        })),
    };
}

/**
 * Ask LinkedLoom v1 callable: answers product-help questions and guides users
 * through creating an inactive (paused) Autopilot persona draft.
 */
/**
 * Which engine handles a message. A live Gemini key (and not mock mode) → the tool-calling assistant.
 * Emulators, mock mode and ASK_LINKEDLOOM_LOCAL_ADAPTER keep the original guided flow, so local runs and existing
 * tests need no AI key. In mock mode a message with a [mock:tool …] marker uses the assistant with a scripted model.
 */
export function useAssistantEngine(message: string): boolean {
    if (isMockEnabled()) return message.includes("[mock:tool");
    return !!process.env.GEMINI_API_KEY?.trim();
}

export const askLinkedLoom = onCall({ timeoutSeconds: 120 }, async (request) => {
    const uid = requireUid(request);
    await enforceRateLimit(uid, "action");
    const parsed = parse(askTurnRequestSchema, request.data);
    const workspaceId = await assertWorkspaceAccess(uid, parsed.workspaceId ?? uid);

    if (useAssistantEngine(parsed.message)) {
        const adapter = isMockEnabled() ? "local_adapter" : "live_ai";
        // A pasted key never reaches a model and is not stored in the conversation.
        if (looksLikeSecret(parsed.message)) {
            return { kind: "answer", reply: SECRET_REPLY, pendingDraft: null, missingFields: [], links: SECRET_LINKS, mutatedDomains: [], adapter } satisfies AskTurnResponse;
        }
        const turnId = newTurnId();
        const result = await runAssistantTurn(
            { uid, workspaceId, message: parsed.message, sessionId: parsed.sessionId, autopilotAvailable: parsed.autopilotAvailable === true, timezone: parsed.timezone },
            { driver: createLiveDriver({ uid, workspaceId, turnId }), tools: createToolDeps() }
        );
        return { ...result, pendingDraft: null, missingFields: [], adapter } satisfies AskTurnResponse;
    }

    let extractor: AskExtractor;
    try {
        extractor = resolveAskExtractor();
    } catch (error) {
        throw new HttpsError(
            "failed-precondition",
            error instanceof Error ? error.message : "Ask LinkedLoom AI extractor is unavailable."
        );
    }

    return processAskTurn(
        {
            extractor,
            loadWorkspaceOptions: defaultLoadWorkspaceOptions,
            createDraft: async ({ uid: actorUid, workspaceId: wsId, input, idempotencyKey }) => {
                const res = await createPersonaInWorkspace({
                    uid: actorUid,
                    workspaceId: wsId,
                    input,
                    status: "paused",
                    idempotencyKey,
                    source: "ask_linkedloom",
                });
                return { id: res.id, status: "paused", deduplicated: res.deduplicated };
            },
        },
        { uid, workspaceId, request: parsed }
    );
});

const confirmRequestSchema = z
    .object({
        workspaceId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/).optional(),
        sessionId: z.string().trim().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
        pendingActionId: z.string().trim().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
        decision: z.enum(["confirm", "cancel"]),
    })
    .strict();

/**
 * The click behind an Ask LinkedLoom confirmation card. Runs (or cancels) the one action the assistant prepared in this
 * conversation: checks the caller owns the session, that the action is still waiting and not expired, and claims it
 * exactly once. The arguments come from what the server stored, never from this request.
 */
export const confirmAskLinkedLoomAction = onCall({ timeoutSeconds: 120 }, async (request): Promise<ConfirmResponse> => {
    const uid = requireUid(request);
    const parsed = parse(confirmRequestSchema, request.data);
    const workspaceId = await assertWorkspaceAccess(uid, parsed.workspaceId ?? uid);
    const deps = { tools: createToolDeps() };
    const tool = parsed.decision === "confirm" ? await pendingToolName({ uid, workspaceId, sessionId: parsed.sessionId }, deps) : undefined;
    await enforceRateLimit(uid, tool ? confirmBucket(tool) : "action");
    const result = await resolvePendingAction({ uid, workspaceId, sessionId: parsed.sessionId, pendingActionId: parsed.pendingActionId, decision: parsed.decision }, deps);
    if (result.kind === "done" && result.tool) await writeAudit(workspaceId, uid, "ask.action", undefined, { tool: result.tool, domains: result.mutatedDomains });
    const { tool: _tool, ...publicResult } = result;
    return publicResult;
});
