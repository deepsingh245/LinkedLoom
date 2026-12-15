import type { ZodType } from "zod";
import type { PostCounts, PostView, PostBucket } from "../../posts/service";

/** Which part of the app a tool changed, so the browser can refresh exactly that data. */
export type MutatedDomain = "posts" | "autopilot" | "analytics" | "integrations";

export interface AskLink {
    label: string;
    href: string;
}

/**
 * Safety tiers.
 *  1  read only
 *  2  reversible write (the model asks a question first when something is missing)
 *  3  needs a click: validated and described, never run inside the model turn (see assistant.ts / confirm)
 * Tier 4 (API keys, Reddit, admin and ops, anything that moves money) has no tools at all.
 */
export type ToolTier = 1 | 2 | 3;

export interface ToolOutput {
    /** What the model sees. Everything user-written in it is fenced before it is sent. */
    result: unknown;
    links?: AskLink[];
    mutated?: MutatedDomain[];
}

export interface PreparedAction {
    /** Both built by the server from validated data, never taken from model text. */
    title: string;
    consequence: string;
    args: Record<string, unknown>;
}

export interface ExecutedAction extends ToolOutput {
    /** What the user is told once it ran (server-written). */
    reply: string;
}

export interface ToolContext {
    /** Verified caller. Never read from model output. */
    uid: string;
    workspaceId: string;
    /** The app has Autopilot switched on (sent by the browser) and the workspace kill switch is not off. */
    autopilotOn: boolean;
    /** Autopilot exists in this deployment but the workspace kill switch is off (the only Autopilot tool is "turn it on"). */
    autopilotStopped: boolean;
    timezone?: string;
    now: number;
    deps: ToolDeps;
}

export interface ToolDef {
    name: string;
    tier: ToolTier;
    description: string;
    schema: ZodType<Record<string, unknown>>;
    /** Whether the model is offered this tool right now. */
    when?: (ctx: ToolContext) => boolean;
    /** Tiers 1 and 2. */
    run?: (ctx: ToolContext, args: Record<string, unknown>) => Promise<ToolOutput>;
    /** Tier 3: check the request and describe it. Must not change anything. */
    prepare?: (ctx: ToolContext, args: Record<string, unknown>) => Promise<PreparedAction>;
    /** Tier 3: runs only from the confirm callable, with the arguments stored by `prepare`. */
    execute?: (ctx: ToolContext, args: Record<string, unknown>) => Promise<ExecutedAction>;
}

export type CallableName =
    | "setPersonaStatus"
    | "setPersonaApprovalMode"
    | "setAutopilotEnabled"
    | "deletePersona"
    | "runResearch"
    | "cancelRun"
    | "retryRun"
    | "updateContentItem"
    | "setContentStatus"
    | "exportContentToDraft"
    | "unscheduleContent"
    | "approveContent"
    | "publishNow"
    | "revokeAIConnection";

export interface PersonaSummary {
    id: string;
    name: string;
    status: string;
    approvalMode: string;
    topics: string[];
    postsPerDay: number;
}

export interface DraftSummary {
    id: string;
    personaId?: string;
    preview: string;
    qualityScore?: number;
}

export interface RunSummary {
    id: string;
    personaId?: string;
    status: string;
    trigger?: string;
    startedAt?: string;
}

export interface ConnectionSummary {
    id: string;
    label: string;
    provider: string;
    status: string;
    /** The workspace's default key: pays once free credits are used up, and for Create Post and Ask. */
    isDefault?: boolean;
}

export interface EngagementSummary {
    published: number;
    publishedLast7Days: number;
    /** null = no published post reports it yet (unknown, not zero). */
    views: number | null;
    interactions: number | null;
}

export interface KnowledgeAnswer {
    source: "knowledge_base" | "help_center";
    summary?: string;
    snippets: Array<{ title: string; content: string }>;
    links: AskLink[];
}

/** Everything the tools touch. Real implementations live in deps.ts; unit tests pass fakes. */
export interface ToolDeps {
    invoke(name: CallableName, uid: string, data: Record<string, unknown>): Promise<Record<string, unknown>>;
    generatePost(uid: string, data: Record<string, unknown>): Promise<{ content: string }>;
    searchKnowledge(query: string): Promise<KnowledgeAnswer>;
    posts: {
        list(uid: string, options: { bucket?: PostBucket; limit?: number }): Promise<PostView[]>;
        counts(uid: string): Promise<PostCounts>;
        get(uid: string, postId: string): Promise<PostView | null>;
        create(uid: string, input: { content: string; scheduledFor?: string }): Promise<PostView>;
        schedule(uid: string, postId: string, scheduledFor: string): Promise<PostView>;
        engagement(uid: string): Promise<EngagementSummary>;
    };
    workspace: {
        personas(workspaceId: string): Promise<PersonaSummary[]>;
        drafts(workspaceId: string, limit: number): Promise<DraftSummary[]>;
        draft(workspaceId: string, contentId: string): Promise<DraftSummary | null>;
        runs(workspaceId: string, limit: number): Promise<RunSummary[]>;
        connections(workspaceId: string): Promise<ConnectionSummary[]>;
        linkedinConnected(uid: string): Promise<boolean>;
        autopilotEnabled(workspaceId: string): Promise<boolean>;
    };
    /** Used to build the persona the same way the guided flow does. */
    createPersona(uid: string, workspaceId: string, fields: Record<string, unknown>, timezone?: string): Promise<{ id: string; name: string; deduplicated: boolean }>;
}
