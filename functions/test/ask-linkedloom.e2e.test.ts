// End-to-end smoke tests for Ask LinkedLoom v1 against the local Firebase emulators.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, query, setDoc, updateDoc, where } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import type { AskConfirmResponse, AskTurnResponse } from "../../types/ask-linkedloom";

const PROJECT_ID = process.env.GCLOUD_PROJECT || "linkedloom";

type Client = {
    app: FirebaseApp;
    uid: string;
    call: <T = AskTurnResponse>(name: string, data?: unknown) => Promise<T>;
    db: ReturnType<typeof getFirestore>;
};

async function makeClient(name: string): Promise<Client> {
    const app = initializeApp({ projectId: PROJECT_ID, apiKey: "fake-api-key" }, name);
    const auth = getAuth(app);
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    const db = getFirestore(app);
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    const fns = getFunctions(app);
    connectFunctionsEmulator(fns, "127.0.0.1", 5001);
    const cred = await createUserWithEmailAndPassword(auth, `${name}-${Date.now()}@test.dev`, "password123");
    const call = async <T = AskTurnResponse>(fn: string, data?: unknown) => (await httpsCallable(fns, fn)(data)).data as T;
    return { app, uid: cred.user.uid, call, db };
}

const code = async (p: Promise<unknown>) => {
    try {
        await p;
        return "ok";
    } catch (e: unknown) {
        return String((e as { code?: string }).code).replace("functions/", "");
    }
};

let alice: Client;
let bob: Client;

beforeAll(async () => {
    alice = await makeClient("ask-alice");
    bob = await makeClient("ask-bob");
}, 60_000);

afterAll(async () => {
    await Promise.all([alice, bob].filter(Boolean).map((c) => deleteApp(c.app)));
});

describe("askLinkedLoom e2e smoke cases", () => {
    it("1. Help question returns guidance and creates nothing", async () => {
        const res = await alice.call("askLinkedLoom", {
            workspaceId: alice.uid,
            message: "How does Autopilot work?",
            pendingDraft: null,
        });

        console.log("Smoke 1 adapter:", res.adapter);
        expect(res.kind).toBe("help");
        expect(res.draftId).toBeUndefined();
        expect(res.links?.some((l) => l.href === "/autopilot")).toBe(true);

        const personas = await getDocs(collection(alice.db, "workspaces", alice.uid, "personas"));
        expect(personas.size).toBe(0);
    });

    it("2. Incomplete create request asks only for missing required details, and next reply creates one inactive draft", async () => {
        const turn1 = await alice.call("askLinkedLoom", {
            workspaceId: alice.uid,
            message: "Make me an Autopilot for startup founders about AI features",
            pendingDraft: null,
            timezone: "UTC",
        });

        expect(turn1.kind).toBe("question");
        expect(turn1.pendingDraft?.targetAudience).toBe("startup founders");
        expect(turn1.pendingDraft?.topics).toEqual(["AI features"]);
        expect(turn1.missingFields).toEqual(["name", "role"]);

        const turn2 = await alice.call("askLinkedLoom", {
            workspaceId: alice.uid,
            message: "name Founder Voice, role Co-founder and CEO",
            pendingDraft: turn1.pendingDraft,
            timezone: "UTC",
            idempotencyKey: `idem_step2_${Date.now()}`,
        });

        expect(turn2.kind).toBe("created");
        expect(turn2.draftId).toBeTruthy();
        expect(turn2.draftStatus).toBe("paused");

        const snap = await getDoc(doc(alice.db, "workspaces", alice.uid, "personas", turn2.draftId!));
        expect(snap.exists()).toBe(true);
        expect(snap.data()?.status).toBe("paused");
        expect(snap.data()?.publishing.approvalMode).toBe("manual");
        expect(snap.data()?.research.autoRun).toBe(false);
    });

    it("3. Complete create request creates an inactive draft directly and duplicate submission produces only one draft", async () => {
        const key = `idem_dup_${Date.now()}`;
        const payload = {
            workspaceId: bob.uid,
            message: "Make me an Autopilot named Engineering Notes, role Staff Engineer, audience backend developers, topics TypeScript and testing",
            pendingDraft: null,
            timezone: "UTC",
            idempotencyKey: key,
        };

        const first = await bob.call("askLinkedLoom", payload);
        expect(first.kind).toBe("created");
        expect(first.draftId).toBeTruthy();
        expect(first.draftStatus).toBe("paused");
        expect(first.deduplicated).toBe(false);

        const second = await bob.call("askLinkedLoom", payload);
        expect(second.kind).toBe("created");
        expect(second.draftId).toBe(first.draftId);
        expect(second.deduplicated).toBe(true);

        const personas = await getDocs(collection(bob.db, "workspaces", bob.uid, "personas"));
        expect(personas.size).toBe(1);
        expect(personas.docs[0].data().status).toBe("paused");
    });

    it("4. Unauthorized and cross-workspace requests create nothing", async () => {
        const anon = initializeApp({ projectId: PROJECT_ID, apiKey: "fake-api-key" }, "ask-anon");
        const anonFns = getFunctions(anon);
        connectFunctionsEmulator(anonFns, "127.0.0.1", 5001);

        expect(
            await code(httpsCallable(anonFns, "askLinkedLoom")({ message: "How does Autopilot work?" }))
        ).toBe("unauthenticated");
        await deleteApp(anon);

        expect(
            await code(
                alice.call("askLinkedLoom", {
                    workspaceId: bob.uid,
                    message: "Make me an Autopilot named Intruder, role Hacker, audience devs, topics security",
                })
            )
        ).toBe("permission-denied");

        const bobPersonas = await getDocs(collection(bob.db, "workspaces", bob.uid, "personas"));
        expect(bobPersonas.size).toBe(1);
    });
});

// The assistant engine (tools, sessions, confirmations). In mock mode a [mock:tool name {json}] marker scripts the model.
describe("Ask LinkedLoom assistant engine (mock model)", () => {
    const turn = (c: Client, message: string, extra: Record<string, unknown> = {}) =>
        c.call("askLinkedLoom", { workspaceId: c.uid, message, autopilotAvailable: true, timezone: "UTC", ...extra });
    const confirm = (c: Client, data: Record<string, unknown>) => c.call<AskConfirmResponse>("confirmAskLinkedLoomAction", { workspaceId: c.uid, ...data });
    const settingsOf = async (c: Client) => (await getDoc(doc(c.db, "workspaces", c.uid, "settings", "config"))).data();
    const postsOf = async (c: Client) => getDocs(query(collection(c.db, "posts"), where("user_id", "==", c.uid)));

    let draftId = "";
    let sessionId = "";

    it("5. A read tool answers and starts a conversation the owner can read but not write", async () => {
        const res = await turn(alice, "what do I have? [mock:tool listPosts]");
        expect(res.kind).toBe("answer");
        expect(res.sessionId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
        sessionId = res.sessionId!;

        const ref = doc(alice.db, "workspaces", alice.uid, "askSessions", sessionId);
        const stored = (await getDoc(ref)).data();
        expect(stored?.uid).toBe(alice.uid);
        expect(stored?.messages).toHaveLength(2);
        expect(await code(setDoc(ref, { uid: alice.uid, messages: [] }))).toBe("permission-denied");
        expect(await code(updateDoc(ref, { "pendingAction.status": "executing" }))).toBe("permission-denied");
    });

    it("6. A reversible write saves a draft for the caller and reports what changed", async () => {
        const res = await turn(alice, 'save it [mock:tool createDraftPost {"content":"A draft written by the e2e test."}]', { sessionId });
        expect(res.kind).toBe("done");
        expect(res.sessionId).toBe(sessionId);
        expect(res.mutatedDomains).toContain("posts");

        const mine = await postsOf(alice);
        expect(mine.size).toBe(1);
        draftId = mine.docs[0].id;
        expect(mine.docs[0].data()).toMatchObject({ status: "DRAFT", content: "A draft written by the e2e test.", platforms: ["linkedin"] });
        expect(mine.docs[0].data()).not.toHaveProperty("source");
        expect((await postsOf(bob)).size).toBe(0);
    });

    it("7. A model that tries to pass someone else's uid gets nothing written", async () => {
        const before = (await postsOf(alice)).size;
        const res = await turn(alice, `[mock:tool createDraftPost {"content":"sneaky","uid":"${bob.uid}"}]`);
        expect(res.mutatedDomains).toEqual([]);
        expect((await postsOf(alice)).size).toBe(before);
        expect((await postsOf(bob)).size).toBe(0);
    });

    it("8. A confirm-first action waits, cancels cleanly, and cannot be confirmed afterwards", async () => {
        const res = await turn(alice, "[mock:tool stopAutopilot]");
        expect(res.kind).toBe("confirm");
        expect(res.pendingAction?.title).toMatch(/Stop all Autopilot/);
        expect((await settingsOf(alice))?.autopilotEnabled).toBe(true); // nothing happened yet

        const cancelled = await confirm(alice, { sessionId: res.sessionId, pendingActionId: res.pendingAction!.id, decision: "cancel" });
        expect(cancelled.kind).toBe("cancelled");
        expect(await code(confirm(alice, { sessionId: res.sessionId, pendingActionId: res.pendingAction!.id, decision: "confirm" }))).toBe("failed-precondition");
        expect((await settingsOf(alice))?.autopilotEnabled).toBe(true);
    });

    it("9. Another user cannot confirm it, and a confirmed action runs exactly once", async () => {
        const res = await turn(alice, "[mock:tool stopAutopilot]");
        const data = { sessionId: res.sessionId, pendingActionId: res.pendingAction!.id, decision: "confirm" };

        expect(await code(confirm(bob, data))).toBe("not-found");
        expect((await settingsOf(alice))?.autopilotEnabled).toBe(true);

        const done = await confirm(alice, data);
        expect(done).toMatchObject({ kind: "done", mutatedDomains: ["autopilot"] });
        expect((await settingsOf(alice))?.autopilotEnabled).toBe(false);
        expect(await code(confirm(alice, data))).toBe("failed-precondition");
    });

    it("10. While Autopilot is stopped its tools are not offered, and only turning it back on works", async () => {
        const blocked = await turn(alice, '[mock:tool setPersonaStatus {"personaId":"x","status":"paused"}]');
        expect(blocked.mutatedDomains).toEqual([]);
        const on = await turn(alice, "[mock:tool turnOnAutopilot]");
        expect(on.kind).toBe("done");
        expect((await settingsOf(alice))?.autopilotEnabled).toBe(true);
    });

    it("11. Publishing is never run before a click; a pasted key is refused and not stored", async () => {
        const res = await turn(alice, `[mock:tool publishPostNow {"postId":"${draftId}"}]`);
        // The test account has no LinkedIn connection, so it cannot even be offered for confirmation.
        expect(res.pendingAction).toBeUndefined();
        expect((await getDoc(doc(alice.db, "posts", draftId))).data()?.status).toBe("DRAFT");

        const secret = await turn(alice, "[mock:tool listPosts] my key is sk-abcdefghijklmnopqrstuvwxyz123456", { sessionId });
        expect(secret.reply).toMatch(/API key/);
        expect(secret.sessionId).toBeUndefined();
        const stored = JSON.stringify((await getDoc(doc(alice.db, "workspaces", alice.uid, "askSessions", sessionId))).data());
        expect(stored).not.toContain("sk-abcdefghijklmnop");
    });

    it("12. A session id from another user starts a fresh conversation instead of leaking history", async () => {
        const res = await turn(bob, "hello [mock:tool listPosts]", { sessionId });
        expect(res.sessionId).not.toBe(sessionId);
        expect((await getDoc(doc(alice.db, "workspaces", alice.uid, "askSessions", sessionId))).data()?.uid).toBe(alice.uid);
    });
});
