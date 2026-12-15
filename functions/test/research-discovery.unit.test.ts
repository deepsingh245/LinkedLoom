import { afterEach, describe, expect, it, vi } from "vitest";

const rank = vi.fn();
const grounding = vi.fn();
vi.mock("../src/ai-core/discovery-engine", () => ({
    rankResearchCandidates: (...args: unknown[]) => rank(...args),
    checkDraftGrounding: (...args: unknown[]) => grounding(...args),
    isDiscoveryEngineOn: () => false,
}));

import { groundDraft, groundingFacts, rankShortlist } from "../src/autopilot/research/discovery";
import { GROUNDING_WEIGHT, qualityScore } from "../src/autopilot/research/verify";

afterEach(() => {
    rank.mockReset();
    grounding.mockReset();
});

const research = { topics: ["small AI models"], keywords: ["devtools", "latency"] };
const items = [
    { title: "Cooking tips", summary: "pasta" },
    { title: "Small models win", summary: "inside devtools" },
    { title: "Gardening", summary: "" },
];

describe("rankShortlist", () => {
    it("reorders by score using the persona's topics and keywords as the query", async () => {
        rank.mockResolvedValue([{ id: "c1", score: 0.9 }, { id: "c2", score: 0.4 }, { id: "c0", score: 0.1 }]);
        const result = await rankShortlist(items, research);
        expect(result.ranked).toBe(true);
        expect(result.items.map((i) => i.title)).toEqual(["Small models win", "Gardening", "Cooking tips"]);

        const [query, records, topN] = rank.mock.calls[0];
        expect(query).toBe("small AI models, devtools, latency");
        expect(records).toEqual([
            { id: "c0", title: "Cooking tips", content: "pasta" },
            { id: "c1", title: "Small models win", content: "inside devtools" },
            { id: "c2", title: "Gardening", content: "Gardening" }, // empty summary falls back to the title
        ]);
        expect(topN).toBe(3);
    });

    it("keeps articles the API did not return, after the ranked ones, and never drops any", async () => {
        rank.mockResolvedValue([{ id: "c2", score: 0.8 }]);
        const result = await rankShortlist(items, research);
        expect(result.items.map((i) => i.title)).toEqual(["Gardening", "Cooking tips", "Small models win"]);
        expect(result.items).toHaveLength(items.length);
    });

    it("ignores ids it does not recognise", async () => {
        rank.mockResolvedValue([{ id: "c9", score: 1 }, { id: "nope", score: 1 }, { id: "c1", score: 0.5 }]);
        const result = await rankShortlist(items, research);
        expect(result.items.map((i) => i.title)).toEqual(["Small models win", "Cooking tips", "Gardening"]);
    });

    it("keeps the current order when ranking is off, fails or there is nothing to rank", async () => {
        rank.mockResolvedValue(null);
        expect(await rankShortlist(items, research)).toEqual({ items, ranked: false });
        expect(await rankShortlist([items[0]], research)).toEqual({ items: [items[0]], ranked: false });
        expect(rank).toHaveBeenCalledTimes(1);
    });
});

describe("grounding", () => {
    const cited = [
        { id: "d0", claims: [{ quote: "Small models run on a laptop." }, { quote: "Latency drops by half." }] },
        { id: "d1", claims: [{ quote: "Teams ship faster." }] },
    ];

    it("turns verbatim quotes (and company context) into facts", () => {
        expect(groundingFacts(cited, "")).toEqual([
            { id: "d0:0", text: "Small models run on a laptop." },
            { id: "d0:1", text: "Latency drops by half." },
            { id: "d1:0", text: "Teams ship faster." },
        ]);
        const facts = groundingFacts(cited, "x".repeat(8000));
        expect(facts.filter((f) => f.id.startsWith("context:"))).toHaveLength(3); // 3500 chars each
        expect(groundingFacts([{ id: "d", claims: [{ quote: "  " }] }], "")).toEqual([]);
    });

    it("summarises the result and keeps at most three short unsupported claims", async () => {
        grounding.mockResolvedValue({
            supportScore: 0.7,
            claims: [
                { text: "ok", citedFactIndices: [0], supported: true },
                ...[1, 2, 3, 4].map((n) => ({ text: `bad ${n} ${"y".repeat(300)}`, citedFactIndices: [], supported: false })),
            ],
        });
        const result = await groundDraft("A post.", cited, "");
        expect(result?.score).toBe(0.7);
        expect(result?.claims).toBe(5);
        expect(result?.unsupported).toHaveLength(3);
        expect(result?.unsupported.every((t) => t.length <= 160)).toBe(true);
        expect(grounding.mock.calls[0][0]).toBe("A post.");
    });

    it("returns null when the check is off or fails", async () => {
        grounding.mockResolvedValue(null);
        expect(await groundDraft("A post.", cited, "")).toBeNull();
    });
});

describe("qualityScore with grounding", () => {
    const base = { distinctDomains: 3, minSourceCount: 2, claimsChecked: 4, claimsSupported: 4, newestSourceAgeHours: 6, freshnessHours: 48 };

    it("is exactly the old score when no grounding check ran", () => {
        expect(qualityScore(base)).toBe(qualityScore({ ...base, groundingScore: undefined }));
        expect(qualityScore({ ...base, groundingScore: Number.NaN })).toBe(qualityScore(base));
    });

    it("blends a small share of the grounding score, clamped to 0-1", () => {
        const plain = qualityScore(base);
        expect(GROUNDING_WEIGHT).toBe(0.2);
        expect(qualityScore({ ...base, groundingScore: 1 })).toBeGreaterThanOrEqual(plain);
        expect(Math.abs(qualityScore({ ...base, groundingScore: 0 }) - plain * 0.8)).toBeLessThanOrEqual(1);
        expect(qualityScore({ ...base, groundingScore: 5 })).toBe(qualityScore({ ...base, groundingScore: 1 }));
        expect(qualityScore({ ...base, groundingScore: 0 })).toBeLessThan(plain);
    });
});
