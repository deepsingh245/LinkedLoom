import { createHash } from "crypto";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { generatePostForUser } from "../../ai";
import { searchProductKnowledge } from "../../ai-core/discovery-engine";
import { linkedinStatus } from "../../autopilot/approval/approve";
import { createPersonaInWorkspace } from "../../autopilot/personas";
import { workspaceRef } from "../../autopilot/workspace";
import { getEngagementSummary, getPostCounts, getPostView, listUserPosts, createDraftPost, scheduleDraftPost } from "../../posts/service";
import { answerCuratedFaq } from "../faq";
import { buildPersonaPayload } from "../persona-draft";
import type { AskPendingDraft } from "../turn";
import type { CallableName, DraftSummary, KnowledgeAnswer, PersonaSummary, ToolDeps } from "./types";

type CallableLike = { run: (request: unknown) => unknown };

/** Callables are loaded on first use, so this module stays light and cannot create an import cycle. */
function callable(name: CallableName): CallableLike {
    switch (name) {
    case "setPersonaStatus": case "setPersonaApprovalMode": case "setAutopilotEnabled": case "deletePersona":
        return (require("../../autopilot/personas") as Record<string, CallableLike>)[name];
    case "runResearch": case "cancelRun": case "retryRun": case "updateContentItem": case "setContentStatus": case "exportContentToDraft":
        return (require("../../autopilot/research/run") as Record<string, CallableLike>)[name];
    case "unscheduleContent": case "approveContent":
        return (require("../../autopilot/approval/approve") as Record<string, CallableLike>)[name];
    case "publishNow":
        return (require("../../publishing/callables") as Record<string, CallableLike>)[name];
    case "revokeAIConnection":
        return (require("../../ai-core/connections") as Record<string, CallableLike>)[name];
    }
}

/**
 * Runs the real callable handler for the verified caller. The model never supplies the uid (it comes from the
 * request token); the callable's own zod schema, rate limit, audit log and invariants apply exactly as in the app.
 */
async function invoke(name: CallableName, uid: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const fn = callable(name);
    const result = await fn.run({ auth: { uid, token: {} }, data, rawRequest: {}, acceptsStreaming: false });
    return (result && typeof result === "object" ? result : {}) as Record<string, unknown>;
}

const text = (value: unknown, max = 240) => {
    const s = typeof value === "string" ? value : "";
    return s.length > max ? `${s.slice(0, max).trimEnd()}…` : s;
};
const iso = (value: unknown): string | undefined => {
    const v = value as { toDate?: () => Date } | undefined;
    return typeof v?.toDate === "function" ? v.toDate().toISOString() : undefined;
};

async function searchKnowledge(query: string): Promise<KnowledgeAnswer> {
    const found = await searchProductKnowledge(query, 4);
    if (found && (found.snippets.length || found.summary)) {
        return {
            source: "knowledge_base",
            summary: found.summary,
            snippets: found.snippets.map((s) => ({ title: s.title, content: s.content })),
            // Only our own routes are ever linked; document URIs from the knowledge base are not passed on.
            links: answerCuratedFaq(query).links,
        };
    }
    const faq = answerCuratedFaq(query);
    return { source: "help_center", snippets: [{ title: "LinkedLoom help", content: faq.answer }], links: faq.links };
}

const personaKey = (workspaceId: string, fields: Record<string, unknown>) =>
    `ask_${createHash("sha1").update(JSON.stringify([workspaceId, fields.name, fields.role, fields.targetAudience, fields.topics])).digest("hex").slice(0, 24)}`;

export function createToolDeps(db: () => Firestore = getFirestore): ToolDeps {
    const content = (workspaceId: string) => workspaceRef(workspaceId).collection("contentItems");
    const draftOf = (idValue: string, d: Record<string, unknown>): DraftSummary => {
        const variants = d.variants as { linkedin?: { text?: string } } | undefined;
        return {
            id: idValue,
            ...(typeof d.personaId === "string" ? { personaId: d.personaId } : {}),
            preview: text(variants?.linkedin?.text),
            ...(typeof d.qualityScore === "number" ? { qualityScore: Math.round(d.qualityScore) } : {}),
        };
    };

    return {
        invoke,
        generatePost: generatePostForUser,
        searchKnowledge,
        posts: {
            list: (uid, options) => listUserPosts(uid, options, db()),
            counts: (uid) => getPostCounts(uid, db()),
            get: (uid, postId) => getPostView(uid, postId, db()),
            create: (uid, input) => createDraftPost(uid, input, db()),
            schedule: (uid, postId, when) => scheduleDraftPost(uid, postId, when, db()),
            engagement: (uid) => getEngagementSummary(uid, db()),
        },
        workspace: {
            personas: async (workspaceId): Promise<PersonaSummary[]> => {
                const snap = await workspaceRef(workspaceId).collection("personas").get();
                return snap.docs.map((d) => {
                    const p = d.data();
                    return {
                        id: d.id,
                        name: text(p.name, 80),
                        status: String(p.status ?? "active"),
                        approvalMode: String(p.publishing?.approvalMode ?? "manual"),
                        topics: ((p.research?.topics as string[] | undefined) ?? []).slice(0, 6).map((t) => text(t, 60)),
                        postsPerDay: Number(p.publishing?.postsPerDay ?? 1),
                    };
                });
            },
            drafts: async (workspaceId, limit) => {
                const snap = await content(workspaceId).where("approvalStatus", "==", "pending").limit(limit).get();
                return snap.docs.map((d) => draftOf(d.id, d.data()));
            },
            draft: async (workspaceId, contentId) => {
                const snap = await content(workspaceId).doc(contentId).get();
                return snap.exists ? draftOf(snap.id, snap.data()!) : null;
            },
            runs: async (workspaceId, limit) => {
                const snap = await workspaceRef(workspaceId).collection("workflowRuns").orderBy("createdAt", "desc").limit(limit).get();
                return snap.docs.map((d) => {
                    const r = d.data();
                    return {
                        id: d.id,
                        ...(typeof r.personaId === "string" ? { personaId: r.personaId } : {}),
                        status: String(r.status ?? "unknown"),
                        ...(typeof r.trigger === "string" ? { trigger: r.trigger } : {}),
                        ...(iso(r.createdAt) ? { startedAt: iso(r.createdAt) } : {}),
                    };
                });
            },
            connections: async (workspaceId) => {
                const snap = await workspaceRef(workspaceId).collection("aiConnections").get();
                return snap.docs
                    .filter((d) => d.data().status !== "revoked")
                    .map((d) => ({ id: d.id, label: text(d.data().label, 80), provider: String(d.data().provider ?? ""), status: String(d.data().status ?? "active"), isDefault: d.data().isDefault === true }));
            },
            linkedinConnected: async (uid) => {
                const s = await linkedinStatus(uid);
                return s.connected && !s.expired;
            },
            autopilotEnabled: async (workspaceId) => (await workspaceRef(workspaceId).collection("settings").doc("config").get()).data()?.autopilotEnabled !== false,
        },
        createPersona: async (uid, workspaceId, fields, timezone) => {
            const draft: AskPendingDraft = {
                name: String(fields.name),
                role: String(fields.role),
                targetAudience: String(fields.targetAudience),
                topics: fields.topics as string[],
                ...(fields.tone ? { tone: fields.tone as AskPendingDraft["tone"] } : {}),
                ...(fields.keywords ? { keywords: fields.keywords as string[] } : {}),
                ...(fields.feedUrls ? { feedUrls: fields.feedUrls as string[] } : {}),
                ...(fields.postsPerDay ? { postsPerDay: fields.postsPerDay as number } : {}),
            };
            const input = buildPersonaPayload(draft, timezone);
            const created = await createPersonaInWorkspace({ uid, workspaceId, input, status: "paused", idempotencyKey: personaKey(workspaceId, fields), source: "ask_linkedloom" });
            return { id: created.id, name: input.name, deduplicated: created.deduplicated };
        },
    };
}
