// "Contact us" form through the real emulators (npm run test:e2e). CONTACT_INBOX_EMAIL and MAIL_TRANSPORT=json come
// from .env.demo-linkedloom-test: each message queues a `mail` document and sendQueuedMail "sends" it (no real email).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions, httpsCallable, type Functions } from "firebase/functions";
import { getApps as getAdminApps, initializeApp as initAdmin } from "firebase-admin/app";
import { getFirestore as getAdminFirestore } from "firebase-admin/firestore";

const PROJECT_ID = process.env.GCLOUD_PROJECT || "demo-linkedloom-test";
const adminDb = () => getAdminFirestore();
const apps: FirebaseApp[] = [];

function makeApp(name: string) {
    const app = initializeApp({ projectId: PROJECT_ID, apiKey: "fake-api-key" }, `${name}-${Date.now()}`);
    apps.push(app);
    const fns = getFunctions(app);
    connectFunctionsEmulator(fns, "127.0.0.1", 5001);
    return { app, fns };
}

const submit = (fns: Functions, data: unknown) =>
    httpsCallable<unknown, { ok: boolean; id?: string }>(fns, "submitContactMessage")(data).then((r) => r.data);

/** Wait for sendQueuedMail to finish with a mail document (SUCCESS or ERROR). */
async function deliveryOf(id: string, timeoutMs = 30_000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const delivery = (await adminDb().doc(`mail/${id}`).get()).data()?.delivery;
        if (delivery?.state === "SUCCESS" || delivery?.state === "ERROR") return delivery;
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error(`mail/${id} was not delivered within ${timeoutMs} ms`);
}

const message = (over: Record<string, unknown> = {}) => ({
    name: "Ada Lovelace",
    email: "ada@example.com",
    topic: "support",
    message: "How do I connect my LinkedIn page?",
    page: "/contact",
    ...over,
});

beforeAll(async () => {
    if (!getAdminApps().length) initAdmin({ projectId: PROJECT_ID });
    // Fresh limits for this run (the signed-out tests share the emulator's 127.0.0.1 bucket).
    const limits = await adminDb().collection("contactRateLimits").listDocuments();
    await Promise.all(limits.map((ref) => ref.delete()));
});

afterAll(async () => {
    await Promise.all(apps.map((app) => deleteApp(app)));
});

describe("submitContactMessage", () => {
    it("stores a signed-out message and queues an email with Reply-To = sender", async () => {
        const { fns } = makeApp("anon");
        const result = await submit(fns, message());
        expect(result.ok).toBe(true);
        expect(result.id).toBeTruthy();

        const stored = (await adminDb().doc(`contactMessages/${result.id}`).get()).data()!;
        expect(stored).toMatchObject({ name: "Ada Lovelace", email: "ada@example.com", topic: "support", page: "/contact", uid: null, status: "new", emailed: true });
        expect(JSON.stringify(stored)).not.toContain("127.0.0.1");

        const mail = (await adminDb().doc(`mail/${result.id}`).get()).data()!;
        expect(mail).toMatchObject({ to: "inbox@linkedloom.test", replyTo: "ada@example.com", contactMessageId: result.id });
        expect(mail.message.subject).toBe("[LinkedLoom] Help with LinkedLoom: Ada Lovelace");

        // sendQueuedMail picks it up and records the delivery.
        const delivery = await deliveryOf(result.id!);
        expect(delivery).toMatchObject({ state: "SUCCESS", attempts: 1, error: null });
        expect(delivery.info.messageId).toBeTruthy();
    });

    it("records a final error for a mail document that can't be sent, without retrying forever", async () => {
        await adminDb().doc("mail/broken-e2e").set({ to: "not-an-address", message: { subject: "Hi", text: "Body" } });
        const delivery = await deliveryOf("broken-e2e");
        expect(delivery).toMatchObject({ state: "ERROR", attempts: 1 });
        expect(delivery.error).toMatch(/recipient/);
    });

    it("drops honeypot submissions silently", async () => {
        const { fns } = makeApp("bot");
        const before = (await adminDb().collection("contactMessages").count().get()).data().count;
        const result = await submit(fns, message({ website: "http://spam.example" }));
        expect(result).toEqual({ ok: true });
        const after = (await adminDb().collection("contactMessages").count().get()).data().count;
        expect(after).toBe(before);
    });

    it("rejects invalid input with a readable message", async () => {
        const { fns } = makeApp("invalid");
        await expect(submit(fns, message({ email: "nope" }))).rejects.toMatchObject({ code: "functions/invalid-argument" });
        await expect(submit(fns, message({ message: "short" }))).rejects.toMatchObject({ code: "functions/invalid-argument" });
        await expect(submit(fns, { ...message(), uid: "forged" })).rejects.toMatchObject({ code: "functions/invalid-argument" });
    });

    it("attaches the signed-in account and limits each sender to 5 messages an hour", async () => {
        const { app, fns } = makeApp("member");
        const auth = getAuth(app);
        connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
        const email = `member-${Date.now()}@test.dev`;
        const cred = await createUserWithEmailAndPassword(auth, email, "password123");

        const first = await submit(fns, message({ email, topic: "account-deletion", page: "/settings/contact" }));
        const stored = (await adminDb().doc(`contactMessages/${first.id}`).get()).data()!;
        expect(stored).toMatchObject({ uid: cred.user.uid, accountEmail: email, topic: "account-deletion" });

        for (let i = 0; i < 4; i++) await submit(fns, message({ email }));
        await expect(submit(fns, message({ email }))).rejects.toMatchObject({
            code: "functions/resource-exhausted",
            message: "You've sent several messages recently. Please try again in an hour.",
        });
    });

    it("keeps contact data away from clients", async () => {
        const { app } = makeApp("reader");
        const db = getFirestore(app);
        connectFirestoreEmulator(db, "127.0.0.1", 8080);
        const any = (await adminDb().collection("contactMessages").limit(1).get()).docs[0];
        await expect(getDoc(doc(db, "contactMessages", any.id))).rejects.toMatchObject({ code: "permission-denied" });
        await expect(getDoc(doc(db, "mail", any.id))).rejects.toMatchObject({ code: "permission-denied" });
    });
});
