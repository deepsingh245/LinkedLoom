/**
 * Test data for the e2e suite, written straight to the local Firebase emulators (never the cloud project).
 * Each call to `seedWorkspace()` creates a fresh throwaway user with:
 *   posts (draft, scheduled, published, failed), Autopilot on, an active persona + a paused persona,
 *   a researched draft with sources, a voice sample, a completed and a failed research run,
 *   and a fake LinkedIn connection so approving a draft can schedule it (nothing is ever published:
 *   the token is fake and the emulator's scheduler doesn't run).
 */
import { randomUUID } from "node:crypto";

const HOST = "127.0.0.1";
export const PROJECT_ID = process.env.E2E_FIREBASE_PROJECT_ID ?? process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "linkedloom";
const AUTH = `http://${HOST}:9099`;
const FIRESTORE = `http://${HOST}:8080/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const FUNCTIONS = `http://${HOST}:5001/${PROJECT_ID}/us-central1`;
const OWNER = { Authorization: "Bearer owner" }; // emulator admin: bypasses security rules

export interface TestUser {
    uid: string;
    email: string;
    password: string;
    displayName: string;
    idToken: string;
}

export interface SeededWorkspace {
    user: TestUser;
    personas: { active: { id: string; name: string }; paused: { id: string; name: string } };
    posts: { draft: string; scheduled: string; published: string; failed: string };
    texts: { draft: string; scheduled: string; published: string; failed: string };
    scheduledAt: Date;
    drafts: { researched: { id: string; topic: string }; voiceSample: { id: string; topic: string } };
    runs: { completed: string; failed: string };
}

// ---------------------------------------------------------------- Firestore REST encoding

type Json = null | boolean | number | string | Date | Json[] | { [key: string]: Json | undefined };

function encode(value: Json | undefined): Record<string, unknown> {
    if (value === null || value === undefined) return { nullValue: null };
    if (value instanceof Date) return { timestampValue: value.toISOString() };
    if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
    switch (typeof value) {
        case "boolean": return { booleanValue: value };
        case "number": return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
        case "string": return { stringValue: value };
        default: return { mapValue: { fields: fields(value) } };
    }
}

const fields = (data: { [key: string]: Json | undefined }) =>
    Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => [k, encode(v)]));

async function setDoc(path: string, data: { [key: string]: Json | undefined }) {
    const res = await fetch(`${FIRESTORE}/${path}`, { method: "PATCH", headers: { ...OWNER, "content-type": "application/json" }, body: JSON.stringify({ fields: fields(data) }) });
    if (!res.ok) throw new Error(`Firestore write ${path} failed: ${res.status} ${await res.text()}`);
}

async function addDoc(collection: string, data: { [key: string]: Json | undefined }): Promise<string> {
    const id = `e2e${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    await setDoc(`${collection}/${id}`, data);
    return id;
}

/** Connect (name) or disconnect (null) LinkedIn on the user's profile, as the app reads it (`profile.linkedin`). */
export async function setUserLinkedIn(user: TestUser, name: string | null) {
    const res = await fetch(`${FIRESTORE}/users/${user.uid}?updateMask.fieldPaths=linkedin`, {
        method: "PATCH",
        headers: { ...OWNER, "content-type": "application/json" },
        body: JSON.stringify({ fields: { linkedin: encode(name) } }),
    });
    if (!res.ok) throw new Error(`Updating users/${user.uid} failed: ${res.status}`);
}

export async function getDocFields(path: string): Promise<Record<string, unknown> | null> {
    const res = await fetch(`${FIRESTORE}/${path}`, { headers: OWNER });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Firestore read ${path} failed: ${res.status}`);
    return ((await res.json()) as { fields?: Record<string, unknown> }).fields ?? {};
}

// ---------------------------------------------------------------- Auth + callables

export async function emulatorsRunning(): Promise<boolean> {
    // The first request from a fresh worker can fail while Node warms up its connection pool; retry a few times.
    for (let attempt = 0; attempt < 4; attempt++) {
        try {
            const res = await fetch(`http://${HOST}:4400/emulators`, { signal: AbortSignal.timeout(5_000) });
            const running = Object.keys(await res.json());
            if (["auth", "firestore", "functions"].every((name) => running.includes(name))) return true;
        } catch {
            try {
                // Fall back to the emulators themselves when the hub endpoint doesn't answer.
                const [auth, firestore] = await Promise.all([fetch(`${AUTH}/`, { signal: AbortSignal.timeout(5_000) }), fetch(`http://${HOST}:8080/`, { signal: AbortSignal.timeout(5_000) })]);
                if (auth.status < 500 && firestore.status < 500) return true;
            } catch {
                // retry
            }
        }
        await new Promise((resolve) => setTimeout(resolve, 750));
    }
    return false;
}

export async function createTestUser(displayName = "Ada Tester"): Promise<TestUser> {
    const email = `e2e-${Date.now()}-${randomUUID().slice(0, 6)}@linkedloom.test`;
    const password = `e2e-${randomUUID().slice(0, 12)}`;
    const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=e2e-fake-key`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, displayName, returnSecureToken: true }),
    });
    if (!res.ok) throw new Error(`Auth emulator sign-up failed: ${res.status} ${await res.text()}`);
    const body = (await res.json()) as { localId: string; idToken: string };
    return { uid: body.localId, email, password, displayName, idToken: body.idToken };
}

export async function callFunction<T>(user: TestUser, name: string, data: unknown): Promise<T> {
    const res = await fetch(`${FUNCTIONS}/${name}`, {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${user.idToken}` },
        body: JSON.stringify({ data }),
    });
    const body = (await res.json()) as { result?: T; error?: { message: string } };
    if (!res.ok || body.error) throw new Error(`${name} failed: ${body.error?.message ?? res.status}`);
    return body.result as T;
}

/** Remove the test user's sign-in (other emulator data is left; it disappears when the emulators restart without export). */
export async function deleteTestUser(user: TestUser) {
    await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:delete?key=e2e-fake-key`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idToken: user.idToken }),
    }).catch(() => undefined);
}

// ---------------------------------------------------------------- Seed data

const daysFromNow = (days: number, hour = 10, minute = 0) => {
    const d = new Date(Date.now() + days * 86_400_000);
    d.setHours(hour, minute, 0, 0);
    return d;
};

const personaInput = (name: string, overrides: Partial<{ tone: string; topics: string[] }> = {}) => ({
    name,
    description: "Shares practical lessons on AI and building software products.",
    identity: { role: "Co-founder of a B2B software startup", targetAudience: "Founders and engineering leads", tone: overrides.tone ?? "professional", language: "English" },
    research: { topics: overrides.topics ?? ["AI", "developer tools"], keywords: [], excludedTopics: [], feedUrls: ["https://hnrss.org/frontpage"], freshnessHours: 48, minSourceCount: 2 },
    publishing: { accountIds: ["linkedin"], postsPerDay: 1, timezone: "UTC", postingWindows: [{ start: "09:00", end: "11:00" }], approvalMode: "manual", allowImages: false },
    ai: { modelProfile: "balanced", monthlyCreditLimit: 100 },
});

export async function seedWorkspace(options: { autopilot?: boolean; posts?: boolean } = {}): Promise<SeededWorkspace> {
    const { autopilot = true, posts = true } = options;
    const user = await createTestUser();
    const now = new Date();

    await setDoc(`users/${user.uid}`, { uid: user.uid, email: user.email, displayName: user.displayName, linkedin: user.displayName, createdAt: now });
    await setDoc(`users/${user.uid}/connections/linkedin`, {
        provider: "linkedin",
        providerUserId: `e2e-${user.uid}`,
        accessToken: "e2e-fake-token-not-a-secret",
        expiresAt: daysFromNow(30),
        name: user.displayName,
        email: user.email,
        createdAt: now,
        updatedAt: now,
    });

    const texts = {
        draft: "Draft: three things we changed after talking to 30 customers.",
        scheduled: "We moved our standups to async. Here's what happened after a month.",
        published: "Shipping small and often beat our quarterly big-bang releases.",
        failed: "Why we stopped estimating in story points.",
    };
    const scheduledAt = daysFromNow(2, 10, 0);
    const postIds = { draft: "", scheduled: "", published: "", failed: "" };
    if (posts) {
        const post = (data: { [key: string]: Json | undefined }) =>
            addDoc("posts", { platforms: ["linkedin"], source: "manual", user_id: user.uid, tone: "PROFESSIONAL", createdAt: now, updatedAt: now, date: now.toISOString(), mediaUrls: [], imageUrl: null, linkedinUrn: "", versions: [], ...data });
        postIds.draft = await post({ status: "DRAFT", content: texts.draft, topic: "Customer research" });
        postIds.scheduled = await post({ status: "SCHEDULED", content: texts.scheduled, scheduledFor: scheduledAt, topic: "Team habits" });
        postIds.published = await post({ status: "PUBLISHED", content: texts.published, scheduledFor: daysFromNow(-3), publishedAt: daysFromNow(-3), views: 1240, likes: 48, comments: 9, shares: 3, topic: "Shipping" });
        postIds.failed = await post({ status: "FAILED", content: texts.failed, scheduledFor: daysFromNow(-1), error: "LinkedIn rejected the post (test fixture)." });
    }

    const personas = { active: { id: "", name: "Founder voice" }, paused: { id: "", name: "Tech explainer" } };
    const drafts = { researched: { id: "", topic: "Why small AI models win inside developer tools" }, voiceSample: { id: "", topic: "Voice sample: hiring your first engineer" } };
    const runs = { completed: "", failed: "" };

    if (autopilot) {
        await callFunction(user, "setAutopilotEnabled", { enabled: true });
        personas.active.id = (await callFunction<{ id: string }>(user, "createPersona", personaInput(personas.active.name))).id;
        personas.paused.id = (await callFunction<{ id: string }>(user, "createPersona", personaInput(personas.paused.name, { tone: "technical", topics: ["open source"] }))).id;
        await callFunction(user, "setPersonaStatus", { personaId: personas.paused.id, status: "paused" });

        const ws = `workspaces/${user.uid}`;
        const step = (name: string, status: string) => ({ name, status, startedAt: now.getTime() - 60_000, finishedAt: now.getTime() - 30_000 });
        runs.completed = await addDoc(`${ws}/workflowRuns`, {
            personaId: personas.active.id, personaName: personas.active.name, personaVersion: 1, trigger: "manual", status: "completed",
            steps: ["discover", "filter", "fetch", "extract", "generate", "verify", "store"].map((name) => step(name, "done")),
            stats: { feedsFetched: 1, candidates: 12, afterFilter: 4, fetched: 4, draftsGenerated: 1, draftsAccepted: 1, aiCalls: 3, credits: 6 },
            notes: [], rejections: [], draftIds: [], credits: 6,
            createdAt: new Date(now.getTime() - 3_600_000), startedAt: new Date(now.getTime() - 3_600_000), finishedAt: new Date(now.getTime() - 3_400_000),
        });
        runs.failed = await addDoc(`${ws}/workflowRuns`, {
            personaId: personas.active.id, personaName: personas.active.name, personaVersion: 1, trigger: "scheduled", status: "failed",
            reason: "No source could be fetched (test fixture).",
            steps: [step("discover", "done"), step("fetch", "failed")],
            stats: { feedsFetched: 0, feedsFailed: 1 }, notes: ["Feed timed out."], rejections: [],
            createdAt: new Date(now.getTime() - 7_200_000), startedAt: new Date(now.getTime() - 7_200_000), finishedAt: new Date(now.getTime() - 7_100_000),
        });

        const researchedText = "Small, specialised AI models are quietly winning inside developer tools.\n\nThey answer in milliseconds, run on a laptop and cost a fraction of a large model. Two releases this week show the trend.";
        drafts.researched.id = await addDoc(`${ws}/contentItems`, {
            personaId: personas.active.id, runId: runs.completed, topic: drafts.researched.topic, masterDraft: researchedText,
            hashtags: ["AI", "DevTools"], variants: { linkedin: { text: researchedText, status: "draft" } },
            sources: [
                { url: "https://example.com/small-models", title: "Small models in the editor", domain: "example.com", publishedAt: daysFromNow(-1), quote: "Latency dropped from 900 ms to 80 ms after switching to a local model." },
                { url: "https://example.org/devtools-report", title: "Developer tools report 2026", domain: "example.org", publishedAt: daysFromNow(-2), quote: "62% of teams now run at least one model locally." },
            ],
            claims: [{ claim: "Latency dropped to 80 ms", quote: "Latency dropped from 900 ms to 80 ms", sourceUrl: "https://example.com/small-models" }],
            qualityScore: 86, approvalStatus: "pending", state: "PENDING_APPROVAL", version: 1, workspaceId: user.uid, tone: "PROFESSIONAL",
            createdAt: new Date(now.getTime() - 3_300_000), updatedAt: new Date(now.getTime() - 3_300_000),
        });
        const sampleText = "Hiring your first engineer is mostly about trust. Here is the one question we ask every candidate.";
        drafts.voiceSample.id = await addDoc(`${ws}/contentItems`, {
            personaId: personas.active.id, runId: "demo", topic: drafts.voiceSample.topic, masterDraft: sampleText,
            hashtags: [], variants: { linkedin: { text: sampleText, status: "draft" } }, sources: [], claims: [],
            qualityScore: null, demo: true, approvalStatus: "pending", state: "PENDING_APPROVAL", version: 1, workspaceId: user.uid,
            createdAt: new Date(now.getTime() - 3_000_000), updatedAt: new Date(now.getTime() - 3_000_000),
        });
    }

    return { user, personas, posts: postIds, texts, scheduledAt, drafts, runs };
}
