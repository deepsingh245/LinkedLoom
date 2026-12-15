import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpsError } from "firebase-functions/v2/https";

const { availableCredits, findDefaultConnection } = vi.hoisted(() => ({
    availableCredits: vi.fn(async (..._args: unknown[]) => 0),
    findDefaultConnection: vi.fn(async (..._args: unknown[]): Promise<unknown> => null),
}));
vi.mock("../src/billing/credits", () => ({ availableCredits, nextRefillLabel: () => "1 January" }));
vi.mock("../src/ai-core/connections-store", () => ({ findDefaultConnection }));

import { isInsufficientCredits, OUT_OF_CREDITS_KIND, outOfCreditsError, personaBilling, resolveBilling, resolveDefaultKey } from "../src/ai-core/billing-source";

const key = (over: Record<string, unknown> = {}) => ({ id: "k1", provider: "gemini", status: "active", isDefault: true, ...over });

beforeEach(() => {
    availableCredits.mockReset().mockResolvedValue(0);
    findDefaultConnection.mockReset().mockResolvedValue(null);
});

describe("resolveBilling (workspace default: credits first, then the default key, else stop)", () => {
    it("uses credits while the workspace can cover the call, even when a default key exists", async () => {
        availableCredits.mockResolvedValue(50);
        findDefaultConnection.mockResolvedValue(key());
        expect(await resolveBilling("w1", { needCredits: 20 })).toEqual({ mode: "managed" });
        expect(findDefaultConnection).not.toHaveBeenCalled();
    });

    it("needs at least one credit even when the call is uncharged", async () => {
        availableCredits.mockResolvedValue(0);
        await expect(resolveBilling("w1", { needCredits: 0 })).rejects.toMatchObject({ code: "resource-exhausted" });
    });

    it("switches to the default key when credits can't cover the call", async () => {
        availableCredits.mockResolvedValue(3);
        findDefaultConnection.mockResolvedValue(key());
        expect(await resolveBilling("w1", { needCredits: 20 })).toEqual({ mode: "byok", connectionId: "k1" });
    });

    it("stops with the out-of-credits error when there is no default key", async () => {
        const error = await resolveBilling("w1", { needCredits: 1 }).catch((e) => e);
        expect(error).toBeInstanceOf(HttpsError);
        expect(error.code).toBe("resource-exhausted");
        expect(error.details).toMatchObject({ kind: OUT_OF_CREDITS_KIND, refillOn: "1 January", keyProblem: false });
        expect(error.message).toMatch(/out of AI credits/);
        expect(error.message).toMatch(/1 January/);
        expect(error.message).toMatch(/Contact us/);
    });

    it("says so when the default key was rejected, and never switches to another key", async () => {
        findDefaultConnection.mockResolvedValue(key({ status: "invalid" }));
        const error = await resolveDefaultKey("w1").catch((e) => e);
        expect(error.details).toMatchObject({ kind: OUT_OF_CREDITS_KIND, keyProblem: true });
        expect(error.message).toMatch(/default AI key isn't working/);
    });
});

describe("images", () => {
    it("have their own message: a user's key can't pay for them", () => {
        expect(outOfCreditsError({ images: true }).message).toMatch(/Image generation uses LinkedLoom credits/);
    });
});

describe("personaBilling", () => {
    it("pins a key, or means credits only, or (absent) follows the workspace default", () => {
        expect(personaBilling({ connectionId: "k9" })).toEqual({ connectionId: "k9" });
        expect(personaBilling({ billing: "credits" })).toEqual({});
        expect(personaBilling({ billing: "default" })).toEqual({ billing: "auto" });
        expect(personaBilling({})).toEqual({ billing: "auto" });
    });
    it("a pinned key wins over everything else", () => {
        expect(personaBilling({ connectionId: "k9", billing: "credits" })).toEqual({ connectionId: "k9" });
    });
});

describe("isInsufficientCredits", () => {
    it("matches only the balance error, not a persona's own monthly limit or other errors", () => {
        expect(isInsufficientCredits(new HttpsError("resource-exhausted", "x", { kind: "insufficient_credits" }))).toBe(true);
        expect(isInsufficientCredits(new HttpsError("resource-exhausted", "x", { kind: "persona_limit" }))).toBe(false);
        expect(isInsufficientCredits(new HttpsError("internal", "x", { kind: "insufficient_credits" }))).toBe(false);
        expect(isInsufficientCredits(new Error("x"))).toBe(false);
    });
});
