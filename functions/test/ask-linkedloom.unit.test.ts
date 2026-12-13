import { afterEach, describe, expect, it, vi } from "vitest";
import { createLocalAskAdapter, resolveAskExtractor } from "../src/ask-linkedloom/extractor";
import { processAskTurn, type AskTurnDeps } from "../src/ask-linkedloom/turn";

function makeDeps(overrides?: Partial<AskTurnDeps>): {
    deps: AskTurnDeps;
    createDraftMock: ReturnType<typeof vi.fn>;
} {
    const createDraftMock = vi.fn(async ({ input }) => ({
        id: "draft_persona_1",
        status: "paused" as const,
        deduplicated: false,
        name: input.name,
    }));

    const deps: AskTurnDeps = {
        extractor: createLocalAskAdapter(),
        loadWorkspaceOptions: async () => ({
            personas: [],
            connections: [],
        }),
        createDraft: createDraftMock,
        ...overrides,
    };
    return { deps, createDraftMock };
}

describe("Ask LinkedLoom unit tests", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("answers a help question with FAQ guidance and links without creating a draft", async () => {
        const { deps, createDraftMock } = makeDeps();
        const res = await processAskTurn(deps, {
            uid: "u1",
            workspaceId: "u1",
            request: { message: "How does Autopilot work?", pendingDraft: null },
        });

        expect(res.kind).toBe("help");
        expect(res.pendingDraft).toBeNull();
        expect(res.draftId).toBeUndefined();
        expect(res.links?.some((l) => l.href === "/autopilot")).toBe(true);
        expect(createDraftMock).not.toHaveBeenCalled();
    });

    it("guides incomplete creation one missing required field at a time and preserves state across a mid-flow help question", async () => {
        const { deps, createDraftMock } = makeDeps();

        const t1 = await processAskTurn(deps, {
            uid: "u1",
            workspaceId: "u1",
            request: { message: "Help me make an Autopilot", pendingDraft: null },
        });
        expect(t1.kind).toBe("question");
        expect(t1.missingFields).toEqual(["name", "role", "targetAudience", "topics"]);
        expect(createDraftMock).not.toHaveBeenCalled();

        // Provide name
        const t2 = await processAskTurn(deps, {
            uid: "u1",
            workspaceId: "u1",
            request: { message: "Founder voice", pendingDraft: t1.pendingDraft },
        });
        expect(t2.kind).toBe("question");
        expect(t2.pendingDraft?.name).toBe("Founder voice");
        expect(t2.missingFields).toEqual(["role", "targetAudience", "topics"]);

        // Switch to help question mid-flow: must answer without losing collected fields
        const tHelp = await processAskTurn(deps, {
            uid: "u1",
            workspaceId: "u1",
            request: { message: "Will LinkedLoom post without asking me?", pendingDraft: t2.pendingDraft },
        });
        expect(tHelp.kind).toBe("help");
        expect(tHelp.pendingDraft?.name).toBe("Founder voice");
        expect(tHelp.missingFields).toEqual(["role", "targetAudience", "topics"]);
        expect(createDraftMock).not.toHaveBeenCalled();

        // Supply remaining fields in one reply -> creates paused draft
        const t3 = await processAskTurn(deps, {
            uid: "u1",
            workspaceId: "u1",
            request: {
                message: "role Co-founder, audience startup founders, topics AI and pricing",
                pendingDraft: tHelp.pendingDraft,
                timezone: "America/New_York",
                idempotencyKey: "req_key_123456",
            },
        });
        expect(t3.kind).toBe("created");
        expect(t3.draftId).toBe("draft_persona_1");
        expect(t3.draftStatus).toBe("paused");
        expect(createDraftMock).toHaveBeenCalledTimes(1);
        const callArg = createDraftMock.mock.calls[0][0];
        expect(callArg.input.name).toBe("Founder voice");
        expect(callArg.input.identity.role).toBe("Co-founder");
        expect(callArg.input.identity.targetAudience).toBe("startup founders");
        expect(callArg.input.research.topics).toEqual(["AI", "pricing"]);
        expect(callArg.input.research.autoRun).toBe(false);
        expect(callArg.input.publishing.approvalMode).toBe("manual");
        expect(callArg.input.publishing.timezone).toBe("America/New_York");
        expect(callArg.idempotencyKey).toBe("req_key_123456");
    });

    it("creates immediately on a complete create request and supports field corrections before creation", async () => {
        const { deps, createDraftMock } = makeDeps();

        const res = await processAskTurn(deps, {
            uid: "u1",
            workspaceId: "u1",
            request: {
                message: "Make me an Autopilot named Product Lead, role VP of Product, audience B2B PMs, topics AI features, SaaS metrics",
                pendingDraft: null,
            },
        });

        expect(res.kind).toBe("created");
        expect(res.draftId).toBe("draft_persona_1");
        expect(createDraftMock).toHaveBeenCalledTimes(1);
    });

    it("cancels an unfinished draft without saving", async () => {
        const { deps, createDraftMock } = makeDeps();

        const res = await processAskTurn(deps, {
            uid: "u1",
            workspaceId: "u1",
            request: {
                message: "cancel",
                pendingDraft: { name: "Half-finished" },
            },
        });

        expect(res.kind).toBe("cancelled");
        expect(res.pendingDraft).toBeNull();
        expect(createDraftMock).not.toHaveBeenCalled();
    });

    it("asks to disambiguate when multiple workspace AI keys match the user's request", async () => {
        const { deps, createDraftMock } = makeDeps({
            loadWorkspaceOptions: async () => ({
                personas: [],
                connections: [
                    { id: "conn_work", label: "Work Gemini", provider: "gemini", status: "active" },
                    { id: "conn_personal", label: "Personal Gemini", provider: "gemini", status: "active" },
                ],
            }),
        });

        const t1 = await processAskTurn(deps, {
            uid: "u1",
            workspaceId: "u1",
            request: {
                message: "Make me an Autopilot named Founder voice, role CEO, audience founders, topics AI using my Gemini key",
                pendingDraft: null,
            },
        });
        expect(t1.kind).toBe("question");
        expect(t1.reply).toContain("Work Gemini");
        expect(t1.reply).toContain("Personal Gemini");
        expect(createDraftMock).not.toHaveBeenCalled();

        const t2 = await processAskTurn(deps, {
            uid: "u1",
            workspaceId: "u1",
            request: {
                message: "use Work Gemini key",
                pendingDraft: t1.pendingDraft,
            },
        });
        expect(t2.kind).toBe("created");
        expect(createDraftMock.mock.calls[0][0].input.ai.connectionId).toBe("conn_work");
    });

    it("refuses local adapter in production when GEMINI_API_KEY is missing", () => {
        vi.stubEnv("GEMINI_API_KEY", "");
        vi.stubEnv("AI_PROVIDER_MOCK", "false");
        vi.stubEnv("FUNCTIONS_EMULATOR", "false");
        vi.stubEnv("ASK_LINKEDLOOM_LOCAL_ADAPTER", "false");

        expect(() => resolveAskExtractor()).toThrow(/GEMINI_API_KEY/);
    });
});
