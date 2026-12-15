import { describe, expect, it } from "vitest";
import { clearAskSession, loadAskSession, MAX_STORED_MESSAGES, queryKeysFor, saveAskSession } from "./session";
import type { AskConversationMessage } from "@/types/ask-linkedloom";

function memoryStorage() {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k), map };
}

const msg = (i: number, extra: Partial<AskConversationMessage> = {}): AskConversationMessage => ({ id: `m${i}`, role: i % 2 ? "assistant" : "user", text: `t${i}`, ...extra });

describe("ask session storage", () => {
  it("round-trips the conversation id and messages per user", () => {
    const storage = memoryStorage();
    saveAskSession(storage, "u1", { sessionId: "abc12345", messages: [msg(0), msg(1)] });
    expect(loadAskSession(storage, "u1")).toEqual({ sessionId: "abc12345", messages: [msg(0), msg(1)] });
    expect(loadAskSession(storage, "u2")).toBeNull();
  });

  it("never stores confirmation cards and keeps only the latest messages", () => {
    const storage = memoryStorage();
    const withCard = msg(1, { pendingAction: { id: "a", title: "Publish", consequence: "Goes live", expiresAt: "2026-01-01T00:00:00Z" }, actionState: "waiting" });
    saveAskSession(storage, "u1", { messages: [withCard, ...Array.from({ length: 40 }, (_, i) => msg(i + 2))] });
    const loaded = loadAskSession(storage, "u1")!;
    expect(loaded.messages).toHaveLength(MAX_STORED_MESSAGES);
    expect(JSON.stringify(loaded)).not.toContain("pendingAction");
    expect(JSON.stringify(loaded)).not.toContain("Goes live");
  });

  it("ignores broken storage, drops malformed messages and can be cleared", () => {
    const storage = memoryStorage();
    storage.setItem("linkedloom:ask:u1", "{not json");
    expect(loadAskSession(storage, "u1")).toBeNull();
    storage.setItem("linkedloom:ask:u1", JSON.stringify({ sessionId: 5, messages: [msg(0), { id: 1 }, null, { id: "x", role: "system", text: "no" }] }));
    expect(loadAskSession(storage, "u1")).toEqual({ sessionId: undefined, messages: [msg(0)] });
    clearAskSession(storage, "u1");
    expect(loadAskSession(storage, "u1")).toBeNull();
    expect(loadAskSession(undefined, "u1")).toBeNull();
    expect(() => saveAskSession(undefined, "u1", { messages: [] })).not.toThrow();
  });

  it("maps changed areas to exactly the query keys to refresh", () => {
    expect(queryKeysFor("u1", ["posts", "posts", "analytics"])).toEqual([["posts", "u1"], ["analytics", "dashboard", "u1"]]);
    expect(queryKeysFor("u1", ["autopilot", "integrations"])).toEqual([["autopilot", "u1"], ["integrations", "linkedin", "status", "u1"]]);
    expect(queryKeysFor("u1", undefined)).toEqual([]);
  });
});
