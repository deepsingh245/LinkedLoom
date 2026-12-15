import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The SDK is mocked: these tests never reach Google.
const search = vi.fn();
const rank = vi.fn();
const checkGrounding = vi.fn();
const constructed = vi.fn();

vi.mock("@google-cloud/discoveryengine", () => ({
    SearchServiceClient: class { constructor(o?: unknown) { constructed("search", o); } search = search; },
    RankServiceClient: class { constructor(o?: unknown) { constructed("rank", o); } rank = rank; },
    GroundedGenerationServiceClient: class { constructor(o?: unknown) { constructed("grounding", o); } checkGrounding = checkGrounding; },
}));

import {
    checkDraftGrounding,
    isDiscoveryEngineOn,
    rankResearchCandidates,
    resetDiscoveryEngineClientsForTests,
    searchProductKnowledge,
    structToJs,
} from "../src/ai-core/discovery-engine";

function enable(extra: Record<string, string> = {}) {
    vi.stubEnv("DISCOVERY_ENGINE_ENABLED", "true");
    vi.stubEnv("DISCOVERY_ENGINE_PROJECT_ID", "test-project");
    vi.stubEnv("DISCOVERY_ENGINE_DATA_STORE_ID", "kb");
    vi.stubEnv("DISCOVERY_ENGINE_RANK_ENABLED", "true");
    vi.stubEnv("DISCOVERY_ENGINE_GROUNDING_ENABLED", "true");
    vi.stubEnv("FUNCTIONS_EMULATOR", "");
    vi.stubEnv("AI_PROVIDER_MOCK", "");
    for (const [k, v] of Object.entries(extra)) vi.stubEnv(k, v);
}

/** What the Node client returns for a protobuf Struct. */
const pbString = (stringValue: string) => ({ kind: "stringValue", stringValue });
const pbList = (values: unknown[]) => ({ kind: "listValue", listValue: { values } });
const pbStruct = (fields: Record<string, unknown>) => ({ kind: "structValue", structValue: { fields } });

beforeEach(() => {
    search.mockReset();
    rank.mockReset();
    checkGrounding.mockReset();
    constructed.mockReset();
    resetDiscoveryEngineClientsForTests();
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("flags", () => {
    it("is off by default and when the master switch is off", () => {
        expect(isDiscoveryEngineOn("search")).toBe(false);
        enable({ DISCOVERY_ENGINE_ENABLED: "false" });
        expect(isDiscoveryEngineOn("rank")).toBe(false);
    });

    it("needs each feature's own flag and the data store for search", () => {
        enable({ DISCOVERY_ENGINE_RANK_ENABLED: "false", DISCOVERY_ENGINE_GROUNDING_ENABLED: "false", DISCOVERY_ENGINE_DATA_STORE_ID: "" });
        expect(isDiscoveryEngineOn("search")).toBe(false);
        expect(isDiscoveryEngineOn("rank")).toBe(false);
        expect(isDiscoveryEngineOn("grounding")).toBe(false);
        enable();
        expect(isDiscoveryEngineOn("search")).toBe(true);
        expect(isDiscoveryEngineOn("rank")).toBe(true);
        expect(isDiscoveryEngineOn("grounding")).toBe(true);
    });

    it("stays off in mock mode and in the emulator unless explicitly allowed", () => {
        enable({ AI_PROVIDER_MOCK: "true", FUNCTIONS_EMULATOR: "true" });
        expect(isDiscoveryEngineOn("rank")).toBe(false);
        enable({ FUNCTIONS_EMULATOR: "true" });
        expect(isDiscoveryEngineOn("rank")).toBe(false);
        enable({ FUNCTIONS_EMULATOR: "true", DISCOVERY_ENGINE_ALLOW_EMULATOR: "true" });
        expect(isDiscoveryEngineOn("rank")).toBe(true);
    });

    it("does not even load the SDK when disabled", async () => {
        expect(await searchProductKnowledge("how do I schedule a post")).toBeNull();
        expect(await rankResearchCandidates("ai", [{ id: "a", title: "t", content: "c" }, { id: "b", title: "t", content: "c" }])).toBeNull();
        expect(await checkDraftGrounding("post", [{ id: "f", text: "fact" }])).toBeNull();
        expect(constructed).not.toHaveBeenCalled();
    });
});

describe("searchProductKnowledge", () => {
    it("returns clean snippets from derived struct data and an optional summary", async () => {
        enable({ DISCOVERY_ENGINE_SUMMARY_ENABLED: "true" });
        search.mockResolvedValue([
            [
                {
                    document: {
                        derivedStructData: pbStruct({
                            title: pbString("Posts and Calendar"),
                            link: pbString("gs://bucket/posts.md"),
                            snippets: pbList([pbStruct({ snippet: pbString("Open <b>Posts</b> to find drafts &amp; scheduled posts.") })]),
                        }),
                    },
                },
            ],
            null,
            { summary: { summaryText: "Posts lists your drafts." } },
        ]);

        const result = await searchProductKnowledge("where are my drafts", 3);
        expect(result).toEqual({
            snippets: [{ title: "Posts and Calendar", content: "Open Posts to find drafts & scheduled posts.", uri: "gs://bucket/posts.md" }],
            summary: "Posts lists your drafts.",
        });

        const [request, options] = search.mock.calls[0];
        expect(request.servingConfig).toBe("projects/test-project/locations/global/collections/default_collection/dataStores/kb/servingConfigs/default_search");
        expect(request.pageSize).toBe(3);
        expect(request.contentSearchSpec.summarySpec).toBeDefined();
        expect(options.autoPaginate).toBe(false);
    });

    it("clamps topK, skips the summary unless enabled, and returns null on an error", async () => {
        enable();
        search.mockResolvedValueOnce([[], null, null]);
        expect(await searchProductKnowledge("hello", 50)).toEqual({ snippets: [] });
        expect(search.mock.calls[0][0].pageSize).toBe(5);
        expect(search.mock.calls[0][0].contentSearchSpec.summarySpec).toBeUndefined();

        search.mockRejectedValueOnce(new Error("7 PERMISSION_DENIED: nope"));
        expect(await searchProductKnowledge("hello")).toBeNull();
    });

    it("uses a regional endpoint outside the global location", async () => {
        enable({ DISCOVERY_ENGINE_LOCATION: "eu" });
        search.mockResolvedValue([[], null, null]);
        await searchProductKnowledge("hello");
        expect(constructed).toHaveBeenCalledWith("search", { apiEndpoint: "eu-discoveryengine.googleapis.com" });
    });

    it("ignores an empty query without calling Google", async () => {
        enable();
        expect(await searchProductKnowledge("   ")).toBeNull();
        expect(search).not.toHaveBeenCalled();
    });
});

describe("structToJs", () => {
    it("converts protobuf values and passes plain JSON through", () => {
        expect(structToJs(pbStruct({ a: pbString("x"), b: pbList([pbString("y")]) }))).toEqual({ a: "x", b: ["y"] });
        expect(structToJs({ a: 1, b: ["x"] })).toEqual({ a: 1, b: ["x"] });
        expect(structToJs(null)).toBeNull();
    });
});

describe("rankResearchCandidates", () => {
    const records = [
        { id: "c0", title: "Cooking tips", content: "pasta" },
        { id: "c1", title: "Small AI models", content: "devtools" },
        { id: "c2", title: "Gardening", content: "tomatoes" },
    ];

    it("sends the ranking config and returns ids sorted by score", async () => {
        enable();
        rank.mockResolvedValue([{ records: [{ id: "c0", score: 0.1 }, { id: "c1", score: 0.9 }, { id: "zzz", score: 0.99 }] }]);

        const ranked = await rankResearchCandidates("small AI models", records, 2);
        expect(ranked).toEqual([{ id: "c1", score: 0.9 }, { id: "c0", score: 0.1 }]); // unknown ids dropped

        const [request] = rank.mock.calls[0];
        expect(request.rankingConfig).toBe("projects/test-project/locations/global/rankingConfigs/default_ranking_config");
        expect(request.model).toBe("semantic-ranker-default@latest");
        expect(request.topN).toBe(2);
        expect(request.records).toHaveLength(3);
    });

    it("honours a configured model and truncates long content", async () => {
        enable({ DISCOVERY_ENGINE_RANK_MODEL: "semantic-ranker-512@latest" });
        rank.mockResolvedValue([{ records: [{ id: "c0", score: 1 }] }]);
        await rankResearchCandidates("q", [{ id: "c0", title: "t", content: "x".repeat(5000) }, records[1]]);
        const [request] = rank.mock.calls[0];
        expect(request.model).toBe("semantic-ranker-512@latest");
        expect(request.records[0].content).toHaveLength(1500);
    });

    it("returns null for fewer than two records, an empty result, or an error", async () => {
        enable();
        expect(await rankResearchCandidates("q", [records[0]])).toBeNull();
        expect(rank).not.toHaveBeenCalled();

        rank.mockResolvedValueOnce([{ records: [] }]);
        expect(await rankResearchCandidates("q", records)).toBeNull();

        rank.mockRejectedValueOnce(new Error("14 UNAVAILABLE"));
        expect(await rankResearchCandidates("q", records)).toBeNull();
    });
});

describe("checkDraftGrounding", () => {
    const facts = [
        { id: "f0", text: "Small models run on a laptop." },
        { id: "f1", text: "Latency drops by half." },
    ];

    it("maps cited chunks back to fact indices and flags unsupported claims", async () => {
        enable();
        checkGrounding.mockResolvedValue([
            {
                supportScore: 0.62,
                citedChunks: [{ index: 1 }, { index: 0 }],
                claims: [
                    { claimText: "Latency drops by half.", citationIndices: [0], groundingCheckRequired: true, score: 0.9 },
                    { claimText: "It is the best tool ever.", citationIndices: [], groundingCheckRequired: true, score: 0.1 },
                    { claimText: "What do you think?", citationIndices: [], groundingCheckRequired: false },
                    { claimText: "Runs on a laptop.", citationIndices: [1], groundingCheckRequired: true, score: 0.3 },
                ],
            },
        ]);

        const result = await checkDraftGrounding("A post.", facts);
        expect(result?.supportScore).toBe(0.62);
        expect(result?.claims).toEqual([
            { text: "Latency drops by half.", citedFactIndices: [1], supported: true },
            { text: "It is the best tool ever.", citedFactIndices: [], supported: false },
            { text: "What do you think?", citedFactIndices: [], supported: true }, // needs no grounding
            { text: "Runs on a laptop.", citedFactIndices: [0], supported: false }, // cited, but below the threshold
        ]);

        const [request] = checkGrounding.mock.calls[0];
        expect(request.groundingConfig).toBe("projects/test-project/locations/global/groundingConfigs/default_grounding_config");
        expect(request.facts).toEqual([
            { factText: facts[0].text, attributes: { id: "f0" } },
            { factText: facts[1].text, attributes: { id: "f1" } },
        ]);
        expect(request.groundingSpec).toEqual({ citationThreshold: 0.6, enableClaimLevelScore: true });
    });

    it("clamps the score, ignores out-of-range chunks, and returns null with no facts or on an error", async () => {
        enable();
        checkGrounding.mockResolvedValueOnce([{ supportScore: 7, citedChunks: [{ index: 99 }], claims: [{ claimText: "x", citationIndices: [0], groundingCheckRequired: true }] }]);
        const result = await checkDraftGrounding("A post.", facts);
        expect(result?.supportScore).toBe(1);
        expect(result?.claims[0]).toEqual({ text: "x", citedFactIndices: [], supported: false });

        expect(await checkDraftGrounding("A post.", [])).toBeNull();
        expect(await checkDraftGrounding("A post.", [{ id: "f", text: "   " }])).toBeNull();

        checkGrounding.mockRejectedValueOnce(new Error("timeout"));
        expect(await checkDraftGrounding("A post.", facts)).toBeNull();
    });
});
