// End-to-end smoke tests for Ask LinkedLoom v1 against the local Firebase emulators.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import type { AskTurnResponse } from "../../types/ask-linkedloom";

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
