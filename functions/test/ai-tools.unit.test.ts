import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { consumeDailyQuota, recordUsage } = vi.hoisted(() => ({
    consumeDailyQuota: vi.fn(async (..._args: unknown[]) => undefined),
    recordUsage: vi.fn(async (..._args: unknown[]) => undefined),
}));
const { usageUpdate } = vi.hoisted(() => ({ usageUpdate: vi.fn(async (..._args: unknown[]) => undefined) }));
vi.mock("../src/ai-core/usage", () => ({ consumeDailyQuota, recordUsage, usageRecordsRef: () => ({ doc: (id: string) => ({ update: (data: unknown) => usageUpdate(id, data) }) }) }));
const { reserveCredits, settleReservation, releaseReservation, availableCredits } = vi.hoisted(() => ({
    reserveCredits: vi.fn(async (..._args: unknown[]) => "res_x"),
    settleReservation: vi.fn(async (..._args: unknown[]) => 1),
    releaseReservation: vi.fn(async (..._args: unknown[]) => undefined),
    availableCredits: vi.fn(async (..._args: unknown[]) => 1000),
}));
vi.mock("../src/billing/credits", () => ({ reserveCredits, settleReservation, releaseReservation, availableCredits, nextRefillLabel: () => "1 January" }));
const { findDefaultConnection, resolveConnectionKey } = vi.hoisted(() => ({
    findDefaultConnection: vi.fn(async (..._args: unknown[]): Promise<unknown> => null),
    resolveConnectionKey: vi.fn(async (..._args: unknown[]) => ({ provider: "gemini", apiKey: "user-key" })),
}));
vi.mock("../src/ai-core/connections-store", () => ({ findDefaultConnection, resolveConnectionKey, markConnectionInvalid: vi.fn(async () => undefined) }));

import { HttpsError } from "firebase-functions/v2/https";
import { runAITools } from "../src/ai-core/execute";
import { ASK_RESERVE_CREDITS, createLiveDriver } from "../src/ask-linkedloom/assistant";
import { parseMockToolCalls } from "../src/ai-core/providers/mock";
import { toGeminiContents } from "../src/ai-core/providers/gemini";

const ctx = {
    workspaceId: "w1",
    uid: "u1",
    feature: "ask.turn",
    chargeCredits: false,
    managedModel: { provider: "gemini" as const, model: "gemini-3.5-flash-lite" },
};
const prompt = { system: "sys", maxOutputTokens: 200 };
const tools = [{ name: "listPosts", description: "List posts", parameters: { type: "object", properties: {} } }];

describe("parseMockToolCalls", () => {
    it("reads markers with and without JSON, nested braces and bracket characters in strings", () => {
        const calls = parseMockToolCalls('hi [mock:tool listPosts] and [mock:tool createDraftPost {"text":"a } ] b","meta":{"x":1}}] done');
        expect(calls.map((c) => c.name)).toEqual(["listPosts", "createDraftPost"]);
        expect(calls[0].args).toEqual({});
        expect(calls[1].args).toEqual({ text: "a } ] b", meta: { x: 1 } });
        expect(new Set(calls.map((c) => c.id)).size).toBe(2);
    });

    it("falls back to empty args for invalid JSON and finds nothing in plain text", () => {
        expect(parseMockToolCalls("[mock:tool x {oops}]")[0].args).toEqual({});
        expect(parseMockToolCalls("nothing here")).toEqual([]);
    });
});

describe("toGeminiContents", () => {
    it("maps user, model and tool turns, and echoes a raw model turn unchanged", () => {
        const raw = { role: "model", parts: [{ functionCall: { name: "listPosts", args: {} }, thoughtSignature: "sig" }] };
        const out = toGeminiContents([
            { role: "user", text: "hello" },
            { role: "model", toolCalls: [{ id: "1", name: "listPosts", args: { a: 1 } }] },
            { role: "tool", results: [{ name: "listPosts", id: "1", result: { n: 2 } }] },
            { role: "model", raw },
        ]);
        expect(out[0]).toEqual({ role: "user", parts: [{ text: "hello" }] });
        expect(out[1]).toEqual({ role: "model", parts: [{ functionCall: { id: "1", name: "listPosts", args: { a: 1 } } }] });
        expect(out[2]).toEqual({ role: "user", parts: [{ functionResponse: { id: "1", name: "listPosts", response: { output: { n: 2 } } } }] });
        expect(out[3]).toBe(raw);
    });
});

describe("runAITools (mock provider)", () => {
    beforeEach(() => {
        process.env.AI_PROVIDER_MOCK = "true";
        process.env.FUNCTIONS_EMULATOR = "true";
        consumeDailyQuota.mockClear();
        recordUsage.mockClear();
    });
    afterEach(() => {
        delete process.env.AI_PROVIDER_MOCK;
        delete process.env.FUNCTIONS_EMULATOR;
    });

    it("returns tool calls for a scripted marker and a text reply after the tool result", async () => {
        const first = await runAITools({ ...ctx, idempotencyKey: "t1:1" }, prompt, { turns: [{ role: "user", text: "show [mock:tool listPosts]" }], tools });
        expect(first.toolCalls).toEqual([{ id: "mock-1", name: "listPosts", args: {} }]);
        expect(first.meta.provider).toBe("gemini");
        expect(first.meta.model).toBe("gemini-3.5-flash-lite");

        const second = await runAITools({ ...ctx, idempotencyKey: "t1:2" }, prompt, {
            turns: [
                { role: "user", text: "show [mock:tool listPosts]" },
                { role: "model", toolCalls: first.toolCalls },
                { role: "tool", results: [{ name: "listPosts", id: "mock-1", result: [] }] },
            ],
            tools,
        });
        expect(second.toolCalls).toEqual([]);
        expect(second.text).toBe("Mock reply after 1 tool result(s).");
    });

    it("answers in text when toolChoice is none", async () => {
        const result = await runAITools({ ...ctx, idempotencyKey: "t2:1" }, prompt, { turns: [{ role: "user", text: "[mock:tool listPosts]" }], tools, toolChoice: "none" });
        expect(result.toolCalls).toEqual([]);
    });

    it("meters every step and only counts the daily cap where the caller sets it", async () => {
        const cap = { bucket: "ask.turn", cap: 100, message: "limit" };
        await runAITools({ ...ctx, dailyCap: cap, idempotencyKey: "t3:1" }, prompt, { turns: [{ role: "user", text: "hi" }], tools });
        await runAITools({ ...ctx, idempotencyKey: "t3:2" }, prompt, { turns: [{ role: "user", text: "hi again" }], tools });
        expect(consumeDailyQuota).toHaveBeenCalledTimes(1);
        expect(consumeDailyQuota).toHaveBeenCalledWith("w1", "ask.turn", 100, "limit");
        expect(recordUsage.mock.calls.map((c) => c[1])).toEqual(["t3:1", "t3:2"]);
    });

    it("surfaces simulated provider failures as errors and records them", async () => {
        await expect(runAITools({ ...ctx, idempotencyKey: "t4:1" }, prompt, { turns: [{ role: "user", text: "[mock:rate_limit]" }], tools })).rejects.toMatchObject({ code: "resource-exhausted" });
        expect(recordUsage).toHaveBeenCalledTimes(1);
    });
});

describe("Ask credits (live driver, mock provider)", () => {
    beforeEach(() => {
        process.env.AI_PROVIDER_MOCK = "true";
        process.env.FUNCTIONS_EMULATOR = "true";
        for (const m of [consumeDailyQuota, recordUsage, reserveCredits, settleReservation, releaseReservation, findDefaultConnection, resolveConnectionKey]) m.mockClear();
        availableCredits.mockResolvedValue(1000);
        findDefaultConnection.mockResolvedValue(null);
    });
    afterEach(() => {
        delete process.env.AI_PROVIDER_MOCK;
        delete process.env.FUNCTIONS_EMULATOR;
    });

    const input = { system: "s", turns: [{ role: "user" as const, text: "hi" }], tools: [], toolChoice: "auto" as const };

    it("holds credits once, runs several steps uncharged, then settles the whole message once (at least 1 credit)", async () => {
        const driver = createLiveDriver({ uid: "u1", workspaceId: "w1", turnId: "turn1" });
        await driver.begin!();
        expect(reserveCredits).toHaveBeenCalledWith("w1", { amount: ASK_RESERVE_CREDITS, idempotencyKey: "ask_turn1", feature: "ask.turn" });
        await driver.step({ ...input, index: 0 });
        await driver.step({ ...input, index: 1 });
        expect(reserveCredits).toHaveBeenCalledTimes(1); // per-step calls do not reserve again
        expect(consumeDailyQuota).toHaveBeenCalledTimes(1); // the daily cap counts the message, not the steps
        await driver.finish!(true);
        expect(settleReservation).toHaveBeenCalledTimes(1);
        const [ws, id, credits] = settleReservation.mock.calls[0] as [string, string, number];
        expect([ws, id]).toEqual(["w1", "res_x"]);
        expect(credits).toBeGreaterThanOrEqual(1);
        expect(releaseReservation).not.toHaveBeenCalled();
        // The charge is shown on the message's first request, so Credits & usage adds up.
        expect(usageUpdate).toHaveBeenCalledWith("ask_turn1_0", { credits: 1 });
    });

    it("releases the hold when nothing was used, and charges what was used when a later step fails", async () => {
        const unused = createLiveDriver({ uid: "u1", workspaceId: "w1", turnId: "turn2" });
        await unused.begin!();
        await unused.finish!(false);
        expect(releaseReservation).toHaveBeenCalledTimes(1);
        expect(settleReservation).not.toHaveBeenCalled();

        const partial = createLiveDriver({ uid: "u1", workspaceId: "w1", turnId: "turn3" });
        await partial.begin!();
        await partial.step({ ...input, index: 0 });
        await expect(partial.step({ ...input, turns: [{ role: "user", text: "[mock:rate_limit]" }], index: 1 })).rejects.toBeTruthy();
        await partial.finish!(false);
        expect(settleReservation).toHaveBeenCalledTimes(1);
    });

    it("runs on the default key, with no hold and no credits, once credits are used up", async () => {
        availableCredits.mockResolvedValue(0);
        findDefaultConnection.mockResolvedValue({ id: "k1", provider: "gemini", status: "active", isDefault: true });
        const driver = createLiveDriver({ uid: "u1", workspaceId: "w1", turnId: "turn5" });
        await driver.begin!();
        expect(reserveCredits).not.toHaveBeenCalled();
        await driver.step({ ...input, index: 0 });
        expect(resolveConnectionKey).toHaveBeenCalledWith("w1", "k1");
        expect(recordUsage.mock.calls[0][2]).toMatchObject({ billingMode: "byok", credits: 0, status: "ok" });
        await driver.finish!(true);
        expect(settleReservation).not.toHaveBeenCalled();
        expect(releaseReservation).not.toHaveBeenCalled();
    });

    it("refuses the message with the out-of-credits error when credits and the default key are both gone", async () => {
        availableCredits.mockResolvedValue(0);
        const driver = createLiveDriver({ uid: "u1", workspaceId: "w1", turnId: "turn6" });
        await expect(driver.begin!()).rejects.toMatchObject({ code: "resource-exhausted", details: { kind: "out_of_credits" } });
        expect(recordUsage).not.toHaveBeenCalled();
    });

    it("falls back to the default key when another request spent the credits between the check and the hold", async () => {
        findDefaultConnection.mockResolvedValue({ id: "k1", provider: "gemini", status: "active", isDefault: true });
        reserveCredits.mockRejectedValueOnce(new HttpsError("resource-exhausted", "Not enough AI credits", { kind: "insufficient_credits" }));
        const driver = createLiveDriver({ uid: "u1", workspaceId: "w1", turnId: "turn7" });
        await driver.begin!();
        await driver.step({ ...input, index: 0 });
        expect(resolveConnectionKey).toHaveBeenCalledWith("w1", "k1");
        await driver.finish!(true);
        expect(settleReservation).not.toHaveBeenCalled();
    });

    it("refuses the message when the balance can't cover it, before any model call", async () => {
        reserveCredits.mockRejectedValueOnce(Object.assign(new Error("Not enough AI credits"), { code: "resource-exhausted" }));
        const driver = createLiveDriver({ uid: "u1", workspaceId: "w1", turnId: "turn4" });
        await expect(driver.begin!()).rejects.toMatchObject({ code: "resource-exhausted" });
        expect(recordUsage).not.toHaveBeenCalled();
    });
});
