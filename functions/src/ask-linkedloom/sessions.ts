import { randomUUID } from "crypto";
import { Firestore, getFirestore, Timestamp } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

/**
 * Ask LinkedLoom conversation state: workspaces/{workspaceId}/askSessions/{sessionId}.
 * Written only here (Admin SDK); clients can read their own sessions (firestore.rules) but never write them.
 * Keeps the last few plain-text turns and at most one confirmation that is waiting for the user.
 */

export const SESSION_TTL_MS = 24 * 3600_000;
export const PENDING_TTL_MS = 10 * 60_000;
export const MAX_SESSION_MESSAGES = 16;
const MAX_MESSAGE_CHARS = 4000;

const SESSION_ID = /^[A-Za-z0-9_-]{8,64}$/;
export const isValidSessionId = (value: unknown): value is string => typeof value === "string" && SESSION_ID.test(value);
export const newSessionId = () => randomUUID();

export interface SessionLink {
    label: string;
    href: string;
}

export interface SessionMessage {
    role: "user" | "assistant";
    text: string;
    links?: SessionLink[];
    at: number;
}

export type PendingStatus = "pending" | "executing" | "done" | "cancelled" | "expired" | "failed";

export interface PendingAction {
    id: string;
    tool: string;
    /** Validated arguments. Never sent back to the browser. */
    args: Record<string, unknown>;
    title: string;
    consequence: string;
    status: PendingStatus;
    createdAt: number;
    expiresAt: number;
}

export interface AskSession {
    id: string;
    messages: SessionMessage[];
    pendingAction?: PendingAction;
}

/** What the browser may see of a waiting confirmation. */
export interface PublicPendingAction {
    id: string;
    title: string;
    consequence: string;
    expiresAt: string;
}

export const publicPending = (pending: PendingAction): PublicPendingAction => ({
    id: pending.id,
    title: pending.title,
    consequence: pending.consequence,
    expiresAt: new Date(pending.expiresAt).toISOString(),
});

const sessionRef = (db: Firestore, workspaceId: string, sessionId: string) => db.collection("workspaces").doc(workspaceId).collection("askSessions").doc(sessionId);

const clampMessages = (messages: SessionMessage[]): SessionMessage[] =>
    messages.slice(-MAX_SESSION_MESSAGES).map((m) => ({ ...m, text: m.text.slice(0, MAX_MESSAGE_CHARS) }));

interface StoredSession {
    uid: string;
    workspaceId: string;
    messages: SessionMessage[];
    pendingAction?: PendingAction;
    expiresAt: Timestamp;
}

/**
 * Loads the caller's session. An unknown, expired, foreign or malformed id starts a fresh session with a new id
 * (a stranger's id is never reused, so a guessed id leaks nothing and cannot be taken over).
 */
export async function loadSession(workspaceId: string, uid: string, sessionId: string | undefined, db: Firestore = getFirestore(), now = Date.now()): Promise<AskSession> {
    if (isValidSessionId(sessionId)) {
        const snap = await sessionRef(db, workspaceId, sessionId).get();
        const data = snap.data() as StoredSession | undefined;
        if (snap.exists && data && data.uid === uid && data.expiresAt.toMillis() > now) {
            const pending = data.pendingAction;
            const live = pending && pending.status === "pending" && pending.expiresAt > now ? pending : undefined;
            return { id: sessionId, messages: data.messages ?? [], ...(live ? { pendingAction: live } : {}) };
        }
    }
    return { id: newSessionId(), messages: [] };
}

/** Saves the turn: replaces the messages (capped) and the waiting confirmation, and pushes the 24 h expiry forward. */
export async function saveSession(workspaceId: string, uid: string, session: AskSession, db: Firestore = getFirestore(), now = Date.now()): Promise<void> {
    const doc: StoredSession = {
        uid,
        workspaceId,
        messages: clampMessages(session.messages),
        expiresAt: Timestamp.fromMillis(now + SESSION_TTL_MS),
        ...(session.pendingAction ? { pendingAction: session.pendingAction } : {}),
    };
    // set() without merge so a stale or consumed pendingAction cannot linger.
    await sessionRef(db, workspaceId, session.id).set({ ...doc, updatedAt: Timestamp.fromMillis(now) });
}

export function newPendingAction(input: { tool: string; args: Record<string, unknown>; title: string; consequence: string }, now = Date.now()): PendingAction {
    return { id: randomUUID(), tool: input.tool, args: input.args, title: input.title, consequence: input.consequence, status: "pending", createdAt: now, expiresAt: now + PENDING_TTL_MS };
}

/**
 * Takes the waiting confirmation for execution: pending → executing, once. A second confirm (double click, replay, another
 * tab), a different id, an expired one or someone else's session is refused, so an action can never run twice.
 */
export async function claimPendingAction(
    workspaceId: string,
    uid: string,
    sessionId: string,
    pendingActionId: string,
    db: Firestore = getFirestore(),
    now = Date.now()
): Promise<PendingAction> {
    if (!isValidSessionId(sessionId)) throw new HttpsError("not-found", "That confirmation is no longer available.");
    const ref = sessionRef(db, workspaceId, sessionId);
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const data = snap.data() as StoredSession | undefined;
        const pending = data?.pendingAction;
        if (!snap.exists || !data || data.uid !== uid || !pending || pending.id !== pendingActionId) {
            throw new HttpsError("not-found", "That confirmation is no longer available.");
        }
        if (pending.status !== "pending") throw new HttpsError("failed-precondition", "That confirmation was already handled.");
        // (Throwing rolls the transaction back, so an expired one simply stays unclaimable; loadSession no longer offers it.)
        if (pending.expiresAt <= now) throw new HttpsError("failed-precondition", "That confirmation expired. Ask again and I will set it up again.");
        tx.update(ref, { "pendingAction.status": "executing", updatedAt: Timestamp.fromMillis(now) });
        return { ...pending, status: "executing" as const };
    });
}

/** Marks a claimed confirmation as done, cancelled or failed (it is never offered again) and appends a note to the chat. */
export async function finishPendingAction(
    workspaceId: string,
    sessionId: string,
    status: "done" | "cancelled" | "failed",
    note: SessionMessage,
    db: Firestore = getFirestore(),
    now = Date.now()
): Promise<void> {
    const ref = sessionRef(db, workspaceId, sessionId);
    await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const data = snap.data() as StoredSession | undefined;
        if (!snap.exists || !data) return;
        tx.update(ref, {
            "pendingAction.status": status,
            messages: clampMessages([...(data.messages ?? []), note]),
            updatedAt: Timestamp.fromMillis(now),
        });
    });
}

/** Cancel does not run anything: pending → cancelled, once. */
export async function cancelPendingAction(workspaceId: string, uid: string, sessionId: string, pendingActionId: string, db: Firestore = getFirestore(), now = Date.now()): Promise<boolean> {
    if (!isValidSessionId(sessionId)) return false;
    const ref = sessionRef(db, workspaceId, sessionId);
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const data = snap.data() as StoredSession | undefined;
        const pending = data?.pendingAction;
        if (!snap.exists || !data || data.uid !== uid || !pending || pending.id !== pendingActionId || pending.status !== "pending") return false;
        tx.update(ref, { "pendingAction.status": "cancelled", updatedAt: Timestamp.fromMillis(now) });
        return true;
    });
}
