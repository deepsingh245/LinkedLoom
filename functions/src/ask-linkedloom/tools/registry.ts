import { z } from "zod";
import { HttpsError } from "firebase-functions/v2/https";
import { escapeBlockText } from "../../ai-core/fence";
import { PostServiceError } from "../../posts/service";
import type { AskLink, ConnectionSummary, ExecutedAction, MutatedDomain, PreparedAction, ToolContext, ToolDef, ToolOutput } from "./types";

/** Longest piece of user-written text a tool result carries back to the model. */
const MAX_FIELD_CHARS = 600;

/** Tool results can hold text people wrote (post text, persona names). Fence it so it reads as data, not instructions. */
export function fenceDeep(value: unknown): unknown {
    if (typeof value === "string") return escapeBlockText(value.length > MAX_FIELD_CHARS ? `${value.slice(0, MAX_FIELD_CHARS)}…` : value);
    if (Array.isArray(value)) return value.map(fenceDeep);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fenceDeep(v)]));
    return value;
}

const id = z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);
const isoWithZone = z.string().trim().min(16).max(40).describe("ISO 8601 date and time WITH a time zone offset, for example 2026-03-02T09:30:00+05:30");
const L = { posts: { label: "Open Posts", href: "/schedule" }, autopilot: { label: "Open Autopilot", href: "/autopilot" }, inbox: { label: "Review drafts", href: "/autopilot#approval" }, runs: { label: "Open research runs", href: "/autopilot#research" } } as const;
const link = (l: AskLink): AskLink => ({ ...l });

const autopilotOn = (ctx: ToolContext) => ctx.autopilotOn;

/** Errors a person can act on become results the model can explain; anything else stays an error. */
export async function guarded<T>(fn: () => Promise<T>): Promise<T | { error: string }> {
    try {
        return await fn();
    } catch (error) {
        if (error instanceof PostServiceError) return { error: error.message };
        if (error instanceof HttpsError && ["invalid-argument", "not-found", "failed-precondition", "resource-exhausted", "permission-denied", "aborted", "already-exists", "deadline-exceeded"].includes(error.code)) {
            return { error: error.message };
        }
        throw error;
    }
}

const out = (result: unknown, extra: Partial<Omit<ToolOutput, "result">> = {}): ToolOutput => ({ result, ...extra });
const failed = (r: unknown): r is { error: string } => !!r && typeof r === "object" && "error" in r && typeof (r as { error: unknown }).error === "string";

/** A guarded call whose failure is reported to the model as a plain result (no links, nothing marked as changed). */
async function attempt(fn: () => Promise<ToolOutput>): Promise<ToolOutput> {
    const r = await guarded(fn);
    return failed(r) ? out({ ok: false, error: r.error }) : r;
}

const personaIdArg = z.object({ personaId: id }).strict();
const contentIdArg = z.object({ contentId: id }).strict();
const runIdArg = z.object({ runId: id }).strict();

const connectionLabel = (c: ConnectionSummary) => `${c.label} (${c.provider})`;

/** Every tool the assistant can use. Tier 4 things (API keys, Reddit, admin, billing) are deliberately not here. */
export const TOOLS: ToolDef[] = [
    // ------------------------------------------------------------------ Tier 1: read only
    {
        name: "searchProductKnowledge",
        tier: 1,
        description: "Look up how LinkedLoom works (features, pages, limits, safety). Use it before answering any product question; answer only from what it returns.",
        schema: z.object({ query: z.string().trim().min(2).max(300) }).strict(),
        run: async (ctx, a) => {
            const found = await ctx.deps.searchKnowledge(String(a.query));
            return out({ source: found.source, summary: found.summary, snippets: found.snippets }, { links: found.links });
        },
    },
    {
        name: "getWorkspaceOverview",
        tier: 1,
        description: "A short picture of the account: post counts, whether LinkedIn is connected and, when Autopilot is on, personas and drafts waiting for review.",
        schema: z.object({}).strict(),
        run: async (ctx) => {
            const [counts, linkedin] = await Promise.all([ctx.deps.posts.counts(ctx.uid), ctx.deps.workspace.linkedinConnected(ctx.uid)]);
            const base: Record<string, unknown> = { posts: counts, linkedinConnected: linkedin };
            if (!ctx.autopilotOn) {
                base.autopilot = ctx.autopilotStopped ? "stopped (the workspace kill switch is on)" : "not available";
                return out(base);
            }
            const [personas, drafts, connections] = await Promise.all([ctx.deps.workspace.personas(ctx.workspaceId), ctx.deps.workspace.drafts(ctx.workspaceId, 25), ctx.deps.workspace.connections(ctx.workspaceId)]);
            base.autopilot = {
                personas: personas.map((p) => ({ id: p.id, name: p.name, status: p.status, approvalMode: p.approvalMode })),
                draftsWaitingForReview: drafts.length >= 25 ? "25 or more" : drafts.length,
                aiKeys: connections.filter((c) => c.status === "active").length,
            };
            return out(base);
        },
    },
    {
        name: "listPosts",
        tier: 1,
        description: "List the person's own posts, newest first (scheduled ones soonest first). Filter by bucket: drafts, scheduled, published, attention (failed or overdue).",
        schema: z.object({ bucket: z.enum(["drafts", "scheduled", "published", "attention"]).optional(), limit: z.number().int().min(1).max(25).optional() }).strict(),
        run: async (ctx, a) => {
            const posts = await ctx.deps.posts.list(ctx.uid, { bucket: a.bucket as never, limit: a.limit as number | undefined });
            return out({ count: posts.length, posts }, { links: [link(L.posts)] });
        },
    },
    {
        name: "getAnalyticsSummary",
        tier: 1,
        description: "Published-post totals and reported engagement. If nothing is published yet, it says so; never invent numbers.",
        schema: z.object({}).strict(),
        run: async (ctx) => {
            const summary = await ctx.deps.posts.engagement(ctx.uid);
            return out(summary.published === 0 ? { published: 0, note: "No published posts yet, so there is nothing to report." } : summary, { links: [{ label: "Open Analytics", href: "/analytics" }] });
        },
    },
    {
        name: "listPersonas",
        tier: 1,
        description: "List Autopilot personas with their status and approval mode.",
        schema: z.object({}).strict(),
        when: autopilotOn,
        run: async (ctx) => out({ personas: await ctx.deps.workspace.personas(ctx.workspaceId) }, { links: [link(L.autopilot)] }),
    },
    {
        name: "listApprovalDrafts",
        tier: 1,
        description: "List Autopilot drafts waiting for review (id, a short preview, quality score).",
        schema: z.object({ limit: z.number().int().min(1).max(15).optional() }).strict(),
        when: autopilotOn,
        run: async (ctx, a) => out({ drafts: await ctx.deps.workspace.drafts(ctx.workspaceId, (a.limit as number | undefined) ?? 8) }, { links: [link(L.inbox)] }),
    },
    {
        name: "listRecentRuns",
        tier: 1,
        description: "List the most recent Autopilot research runs (id, status).",
        schema: z.object({ limit: z.number().int().min(1).max(10).optional() }).strict(),
        when: autopilotOn,
        run: async (ctx, a) => out({ runs: await ctx.deps.workspace.runs(ctx.workspaceId, (a.limit as number | undefined) ?? 5) }, { links: [link(L.runs)] }),
    },
    {
        name: "listAiConnections",
        tier: 1,
        description: "List the person's saved AI provider keys by label and provider (never the keys).",
        schema: z.object({}).strict(),
        when: autopilotOn,
        run: async (ctx) => out({ connections: await ctx.deps.workspace.connections(ctx.workspaceId) }, { links: [{ label: "Open AI keys", href: "/settings/ai-keys" }] }),
    },

    // ------------------------------------------------------------------ Tier 2: reversible writes
    {
        name: "generatePostDraft",
        tier: 2,
        description: "Write post text with AI from a topic and return it WITHOUT saving. Show it to the person; save it only if they want it (createDraftPost).",
        schema: z.object({
            topic: z.string().trim().min(3).max(1500),
            tone: z.enum(["professional", "casual", "viral", "storytelling"]).optional(),
        }).strict(),
        run: async (ctx, a) => attempt(async () => {
            const { content } = await ctx.deps.generatePost(ctx.uid, { mode: "topic", text: a.topic, ...(a.tone ? { tone: a.tone } : {}) });
            return out({ content, saved: false });
        }),
    },
    {
        name: "createDraftPost",
        tier: 2,
        description: "Save a LinkedIn post as a draft, or schedule it when scheduledFor is given. Ask for the exact text first; never write the post yourself unless asked. Never publishes.",
        schema: z.object({ content: z.string().trim().min(1).max(3000), scheduledFor: isoWithZone.optional() }).strict(),
        run: async (ctx, a) => attempt(async () => {
            const post = await ctx.deps.posts.create(ctx.uid, { content: String(a.content), scheduledFor: a.scheduledFor as string | undefined });
            return out({ ok: true, post }, { links: [link(L.posts)], mutated: ["posts", "analytics"] });
        }),
    },
    {
        name: "scheduleDraftPost",
        tier: 2,
        description: "Schedule an existing draft (from listPosts) for a future time. Ask the person for the date, time and time zone if they have not given them.",
        schema: z.object({ postId: id, scheduledFor: isoWithZone }).strict(),
        run: async (ctx, a) => attempt(async () => {
            const post = await ctx.deps.posts.schedule(ctx.uid, String(a.postId), String(a.scheduledFor));
            return out({ ok: true, post }, { links: [link(L.posts)], mutated: ["posts"] });
        }),
    },
    {
        name: "createPersona",
        tier: 2,
        description: "Create a paused Autopilot persona (manual approval, automatic research off). Requires name, role, targetAudience and at least one topic; ask for anything missing.",
        schema: z.object({
            name: z.string().trim().min(1).max(60),
            role: z.string().trim().min(1).max(120),
            targetAudience: z.string().trim().min(1).max(300),
            topics: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
            tone: z.enum(["professional", "casual", "technical"]).optional(),
            keywords: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
            feedUrls: z.array(z.string().trim().max(2048)).max(20).optional(),
            postsPerDay: z.number().int().min(1).max(10).optional(),
        }).strict(),
        when: autopilotOn,
        run: async (ctx, a) => attempt(async () => {
            const created = await ctx.deps.createPersona(ctx.uid, ctx.workspaceId, a, ctx.timezone);
            return out(
                { ok: true, personaId: created.id, name: created.name, status: "paused", approvalMode: "manual", alreadyExisted: created.deduplicated },
                { links: [{ label: "Open in editor", href: `/autopilot/${created.id}` }], mutated: ["autopilot"] }
            );
        }),
    },
    {
        name: "setPersonaStatus",
        tier: 2,
        description: "Pause, resume (active) or archive a persona. All of these can be undone.",
        schema: z.object({ personaId: id, status: z.enum(["active", "paused", "archived"]) }).strict(),
        when: autopilotOn,
        run: async (ctx, a) => attempt(async () => {
            const r = await ctx.deps.invoke("setPersonaStatus", ctx.uid, { personaId: a.personaId, status: a.status });
            return out({ ok: true, ...r }, { links: [link(L.autopilot)], mutated: ["autopilot"] });
        }),
    },
    {
        name: "switchPersonaToManualApproval",
        tier: 2,
        description: "Put a persona back on manual approval (drafts wait for review). Safe; does not touch posts already scheduled.",
        schema: personaIdArg,
        when: autopilotOn,
        run: async (ctx, a) => attempt(async () => {
            const r = await ctx.deps.invoke("setPersonaApprovalMode", ctx.uid, { personaId: a.personaId, mode: "manual" });
            return out({ ok: true, ...r }, { links: [link(L.autopilot)], mutated: ["autopilot"] });
        }),
    },
    {
        name: "turnOnAutopilot",
        tier: 2,
        description: "Turn Autopilot back on after it was stopped with the kill switch.",
        schema: z.object({}).strict(),
        when: (ctx) => ctx.autopilotStopped,
        run: async (ctx) => attempt(async () => {
            await ctx.deps.invoke("setAutopilotEnabled", ctx.uid, { enabled: true });
            return out({ ok: true, autopilotEnabled: true }, { links: [link(L.autopilot)], mutated: ["autopilot"] });
        }),
    },
    {
        name: "runResearch",
        tier: 2,
        description: "Start a research run now for one persona. It uses AI credits and takes a few minutes; say so. Drafts then appear for review.",
        schema: personaIdArg,
        when: autopilotOn,
        run: async (ctx, a) => attempt(async () => {
            const r = await ctx.deps.invoke("runResearch", ctx.uid, { personaId: a.personaId });
            return out({ ok: true, ...r, note: "Research is running in the background. Drafts will appear in the approval inbox." }, { links: [link(L.runs)], mutated: ["autopilot"] });
        }),
    },
    {
        name: "cancelRun",
        tier: 2,
        description: "Stop a queued or running research run.",
        schema: runIdArg,
        when: autopilotOn,
        run: async (ctx, a) => attempt(async () => {
            const r = await ctx.deps.invoke("cancelRun", ctx.uid, { runId: a.runId });
            return out({ ok: true, ...r }, { links: [link(L.runs)], mutated: ["autopilot"] });
        }),
    },
    {
        name: "retryRun",
        tier: 2,
        description: "Run again after a failed, stopped or cancelled research run (uses credits).",
        schema: runIdArg,
        when: autopilotOn,
        run: async (ctx, a) => attempt(async () => {
            const r = await ctx.deps.invoke("retryRun", ctx.uid, { runId: a.runId });
            return out({ ok: true, ...r }, { links: [link(L.runs)], mutated: ["autopilot"] });
        }),
    },
    {
        name: "updateContentItem",
        tier: 2,
        description: "Replace the text of an Autopilot draft (40 to 3000 characters). Ask for the exact new text first.",
        schema: z.object({ contentId: id, text: z.string().trim().min(40).max(3000) }).strict(),
        when: autopilotOn,
        run: async (ctx, a) => attempt(async () => {
            const r = await ctx.deps.invoke("updateContentItem", ctx.uid, { contentId: a.contentId, text: a.text });
            return out({ ok: true, ...r }, { links: [link(L.inbox)], mutated: ["autopilot", "posts"] });
        }),
    },
    {
        name: "rejectOrRestoreDraft",
        tier: 2,
        description: "Reject an Autopilot draft (status rejected) or put it back in the review list (status pending).",
        schema: z.object({ contentId: id, status: z.enum(["pending", "rejected"]) }).strict(),
        when: autopilotOn,
        run: async (ctx, a) => attempt(async () => {
            const r = await ctx.deps.invoke("setContentStatus", ctx.uid, { contentId: a.contentId, status: a.status });
            return out({ ok: true, ...r }, { links: [link(L.inbox)], mutated: ["autopilot"] });
        }),
    },
    {
        name: "exportContentToDraft",
        tier: 2,
        description: "Copy an Autopilot draft into the person's normal post drafts so they can edit it in the editor. Nothing is scheduled.",
        schema: contentIdArg,
        when: autopilotOn,
        run: async (ctx, a) => attempt(async () => {
            const r = await ctx.deps.invoke("exportContentToDraft", ctx.uid, { contentId: a.contentId });
            return out({ ok: true, ...r }, { links: [link(L.posts)], mutated: ["autopilot", "posts"] });
        }),
    },
    {
        name: "unscheduleContent",
        tier: 2,
        description: "Take an approved Autopilot draft off the schedule and back to review.",
        schema: contentIdArg,
        when: autopilotOn,
        run: async (ctx, a) => attempt(async () => {
            const r = await ctx.deps.invoke("unscheduleContent", ctx.uid, { contentId: a.contentId });
            return out({ ok: true, ...r }, { links: [link(L.inbox)], mutated: ["autopilot", "posts"] });
        }),
    },

    // ------------------------------------------------------------------ Tier 3: confirm first (never run in the model turn)
    {
        name: "publishPostNow",
        tier: 3,
        description: "Publish an existing post to LinkedIn right away. The person confirms with a button first; call this once they clearly asked to publish a specific post.",
        schema: z.object({ postId: id }).strict(),
        prepare: async (ctx, a) => {
            const post = await ctx.deps.posts.get(ctx.uid, String(a.postId));
            if (!post) throw new HttpsError("not-found", "I couldn't find that post.");
            if (post.bucket === "published") throw new HttpsError("failed-precondition", "That post is already published.");
            if (post.status === "PUBLISHING") throw new HttpsError("failed-precondition", "That post is being published right now.");
            if (!(await ctx.deps.workspace.linkedinConnected(ctx.uid))) throw new HttpsError("failed-precondition", "LinkedIn is not connected. Connect it in Settings first.");
            return {
                title: "Publish this post to LinkedIn now",
                consequence: `It goes live on your LinkedIn profile right away and cannot be unpublished from here. Post: "${post.preview.slice(0, 140)}"`,
                args: { postId: post.id },
            };
        },
        execute: async (ctx, a) => {
            const r = await ctx.deps.invoke("publishNow", ctx.uid, { postId: a.postId });
            const status = String(r.status ?? "").toUpperCase();
            const published = status === "PUBLISHED";
            const why = typeof r.error === "string" && r.error ? ` ${r.error}` : "";
            return {
                reply: published ? "Published to LinkedIn." : `The post was not published (${status.toLowerCase().replace(/_/g, " ") || "no result"}).${why} Check it under Posts.`,
                result: r,
                links: [link(L.posts)],
                mutated: ["posts", "analytics", "integrations"],
            };
        },
    },
    {
        name: "approveDraft",
        tier: 3,
        description: "Approve an Autopilot draft and schedule it for LinkedIn (next free slot, or scheduledFor). The person confirms with a button first.",
        schema: z.object({ contentId: id, scheduledFor: isoWithZone.optional() }).strict(),
        when: autopilotOn,
        prepare: async (ctx, a) => {
            const draft = await ctx.deps.workspace.draft(ctx.workspaceId, String(a.contentId));
            if (!draft) throw new HttpsError("not-found", "I couldn't find that draft.");
            const when = a.scheduledFor ? ` for ${String(a.scheduledFor)}` : " in the next free posting slot";
            return {
                title: "Approve and schedule this draft",
                consequence: `It will be scheduled${when} and then published to your LinkedIn profile automatically. You can unschedule it until it starts publishing. Draft: "${draft.preview.slice(0, 140)}"`,
                args: { contentId: draft.id, ...(a.scheduledFor ? { scheduledFor: a.scheduledFor } : {}) },
            };
        },
        execute: async (ctx, a) => {
            const r = await ctx.deps.invoke("approveContent", ctx.uid, { contentId: a.contentId, ...(a.scheduledFor ? { scheduledFor: a.scheduledFor } : {}) });
            return { reply: `Approved and scheduled${r.scheduledFor ? ` for ${String(r.scheduledFor)}` : ""}.`, result: r, links: [link(L.posts)], mutated: ["autopilot", "posts"] };
        },
    },
    {
        name: "turnOnAutoPublish",
        tier: 3,
        description: "Let one persona publish to LinkedIn without review (auto-publish). The person confirms with a button first.",
        schema: personaIdArg,
        when: autopilotOn,
        prepare: async (ctx, a) => {
            const persona = (await ctx.deps.workspace.personas(ctx.workspaceId)).find((p) => p.id === a.personaId);
            if (!persona) throw new HttpsError("not-found", "I couldn't find that persona.");
            if (persona.status === "archived") throw new HttpsError("failed-precondition", "Restore the persona first.");
            if (persona.approvalMode === "automatic") throw new HttpsError("failed-precondition", "That persona already publishes without review.");
            if (!(await ctx.deps.workspace.linkedinConnected(ctx.uid))) throw new HttpsError("failed-precondition", "Connect LinkedIn in Settings before turning on auto-publish.");
            return {
                title: `Turn on auto-publish for "${persona.name}"`,
                consequence: "Drafts that pass verification with a high enough quality score will be scheduled and published to LinkedIn without you reviewing them. You can switch back to manual approval at any time.",
                args: { personaId: persona.id },
            };
        },
        execute: async (ctx, a) => {
            // `acknowledge` is set here, after the click, and nowhere else.
            const r = await ctx.deps.invoke("setPersonaApprovalMode", ctx.uid, { personaId: a.personaId, mode: "automatic", acknowledge: true });
            return { reply: "Auto-publish is on for that persona. Switch it back to manual approval any time.", result: r, links: [link(L.autopilot)], mutated: ["autopilot"] };
        },
    },
    {
        name: "stopAutopilot",
        tier: 3,
        description: "Use the kill switch: stop all Autopilot research and approvals in the workspace. The person confirms with a button first.",
        schema: z.object({}).strict(),
        when: autopilotOn,
        prepare: async () => ({
            title: "Stop all Autopilot activity",
            consequence: "Research runs, scheduled research and Autopilot approvals stop for every persona until you turn Autopilot back on. Posts that are already scheduled are not removed.",
            args: {},
        }),
        execute: async (ctx) => {
            const r = await ctx.deps.invoke("setAutopilotEnabled", ctx.uid, { enabled: false });
            return { reply: "Autopilot is stopped. Say the word and I will turn it back on.", result: r, links: [link(L.autopilot)], mutated: ["autopilot"] };
        },
    },
    {
        name: "deletePersona",
        tier: 3,
        description: "Permanently delete an ARCHIVED persona. (Archive it first with setPersonaStatus.) The person confirms with a button first.",
        schema: personaIdArg,
        when: autopilotOn,
        prepare: async (ctx, a) => {
            const persona = (await ctx.deps.workspace.personas(ctx.workspaceId)).find((p) => p.id === a.personaId);
            if (!persona) throw new HttpsError("not-found", "I couldn't find that persona.");
            if (persona.status !== "archived") throw new HttpsError("failed-precondition", "Only an archived persona can be deleted. Archive it first, then ask me again.");
            return {
                title: `Delete persona "${persona.name}"`,
                consequence: "The persona and its settings are removed for good. Drafts and posts it already made stay where they are. This cannot be undone.",
                args: { personaId: persona.id },
            };
        },
        execute: async (ctx, a) => {
            const r = await ctx.deps.invoke("deletePersona", ctx.uid, { personaId: a.personaId });
            return { reply: "The persona is deleted.", result: r, links: [link(L.autopilot)], mutated: ["autopilot"] };
        },
    },
    {
        name: "revokeAiConnection",
        tier: 3,
        description: "Delete a saved AI provider key (from listAiConnections). The person confirms with a button first.",
        schema: z.object({ connectionId: id }).strict(),
        when: autopilotOn,
        prepare: async (ctx, a) => {
            const connection = (await ctx.deps.workspace.connections(ctx.workspaceId)).find((c) => c.id === a.connectionId);
            if (!connection) throw new HttpsError("not-found", "I couldn't find that AI key.");
            if (connection.status === "revoked") throw new HttpsError("failed-precondition", "That key is already removed.");
            return {
                title: `Remove the AI key ${connectionLabel(connection)}`,
                consequence: "The stored key is deleted and any persona using it switches to LinkedLoom credits. To use the key again you have to add it again.",
                args: { connectionId: connection.id },
            };
        },
        execute: async (ctx, a) => {
            const r = await ctx.deps.invoke("revokeAIConnection", ctx.uid, { connectionId: a.connectionId });
            return { reply: "The AI key is removed.", result: r, links: [{ label: "Open AI keys", href: "/settings/ai-keys" }], mutated: ["autopilot"] };
        },
    },
];

export const toolByName = (name: string): ToolDef | undefined => TOOLS.find((t) => t.name === name);

/** The tools offered to the model for this caller right now. */
export function availableTools(ctx: ToolContext): ToolDef[] {
    return TOOLS.filter((t) => !t.when || t.when(ctx));
}

/** JSON-schema declaration for the provider (zod → JSON Schema, minus keys Gemini does not take). */
export function toDeclaration(tool: ToolDef) {
    const schema = z.toJSONSchema(tool.schema as z.ZodType) as Record<string, unknown>;
    delete schema.$schema;
    return { name: tool.name, description: tool.description, parameters: schema };
}

export type { ExecutedAction, MutatedDomain, PreparedAction };
