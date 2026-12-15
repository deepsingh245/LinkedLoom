import { queryKeys } from "@/lib/query/query-keys";
import type { AskConversationMessage, AskMutatedDomain } from "@/types/ask-linkedloom";

/** The conversation id and visible messages live in sessionStorage: they survive a reload but end with the tab. */
const KEY_PREFIX = "linkedloom:ask:";
export const MAX_STORED_MESSAGES = 30;

export interface StoredAskSession {
  sessionId?: string;
  messages: AskConversationMessage[];
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const keyFor = (userId: string) => `${KEY_PREFIX}${userId}`;

export function loadAskSession(storage: StorageLike | undefined, userId: string | undefined): StoredAskSession | null {
  if (!storage || !userId) return null;
  try {
    const raw = storage.getItem(keyFor(userId));
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<StoredAskSession>;
    const messages = Array.isArray(data.messages)
      ? data.messages.filter((m): m is AskConversationMessage => !!m && typeof m.id === "string" && (m.role === "user" || m.role === "assistant") && typeof m.text === "string")
      : [];
    return { sessionId: typeof data.sessionId === "string" ? data.sessionId : undefined, messages };
  } catch {
    return null;
  }
}

/** Confirmation cards are not stored: whatever was waiting is resolved or expired by the time the page is back. */
export function saveAskSession(storage: StorageLike | undefined, userId: string | undefined, session: StoredAskSession) {
  if (!storage || !userId) return;
  try {
    const messages = session.messages
      .slice(-MAX_STORED_MESSAGES)
      .map((m) => {
        const copy = { ...m };
        delete copy.pendingAction;
        delete copy.actionState;
        return copy;
      });
    storage.setItem(keyFor(userId), JSON.stringify({ sessionId: session.sessionId, messages }));
  } catch {
    // Storage full or blocked: the chat still works, it just won't survive a reload.
  }
}

export function clearAskSession(storage: StorageLike | undefined, userId: string | undefined) {
  if (!storage || !userId) return;
  try {
    storage.removeItem(keyFor(userId));
  } catch {
    // ignore
  }
}

/** Query keys to refresh after an action changed these parts of the app. */
export function queryKeysFor(userId: string, domains: AskMutatedDomain[] | undefined): ReadonlyArray<readonly unknown[]> {
  const keys: Array<readonly unknown[]> = [];
  for (const domain of new Set(domains ?? [])) {
    if (domain === "posts") keys.push(queryKeys.posts.all(userId));
    if (domain === "autopilot") keys.push(queryKeys.autopilot.all(userId));
    if (domain === "analytics") keys.push(queryKeys.analytics.dashboard(userId));
    if (domain === "integrations") keys.push(queryKeys.integrations.linkedinStatus(userId));
  }
  return keys;
}
