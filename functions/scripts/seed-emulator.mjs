// Seeds the LOCAL Firebase emulators with a ready-to-use account, then saves a snapshot that
// `npm run emulators` loads on every start. Never touches the real project: every SDK below is
// pointed at 127.0.0.1 before it is loaded.
//
//   npm run emulators:fresh     (terminal 1, first time only)
//   npm run seed                (terminal 2)  -> creates the data and saves ../.emulator-data
//   npm run seed:reset          wipes the emulators first, then seeds again
//
// Login afterwards: demo@linkedloom.test / password123

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HOST = "127.0.0.1";
const PORTS = { hub: 4400, auth: 9099, firestore: 8080, functions: 5001 };
const EMAIL = "demo@linkedloom.test";
const PASSWORD = "password123";
const NAME = "Demo User";

const here = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT_DIR = path.resolve(here, "..", "..", ".emulator-data");
const reset = process.argv.includes("--reset");

const projectId =
    process.env.SEED_PROJECT_ID ||
    JSON.parse(fs.readFileSync(path.resolve(here, "..", ".firebaserc"), "utf8")).projects.default;

process.env.FIRESTORE_EMULATOR_HOST = `${HOST}:${PORTS.firestore}`;
process.env.FIREBASE_AUTH_EMULATOR_HOST = `${HOST}:${PORTS.auth}`;
process.env.GCLOUD_PROJECT = projectId;

const step = (msg) => console.log(`- ${msg}`);
const fail = (msg) => {
    console.error(`\nSeed failed: ${msg}`);
    process.exit(1);
};

async function emulatorsRunning() {
    try {
        const res = await fetch(`http://${HOST}:${PORTS.hub}/emulators`);
        const running = Object.keys(await res.json());
        return ["auth", "firestore", "functions"].every((e) => running.includes(e));
    } catch {
        return false;
    }
}

async function wipe() {
    const base = (port, p) => `http://${HOST}:${port}/emulator/v1/projects/${projectId}${p}`;
    await fetch(base(PORTS.firestore, "/databases/(default)/documents"), { method: "DELETE" });
    await fetch(base(PORTS.auth, "/accounts"), { method: "DELETE" });
}

const daysFromNow = (days, hour = 9, minute = 30) => {
    const d = new Date(Date.now() + days * 86_400_000);
    d.setHours(hour, minute, 0, 0);
    return d;
};

const persona = (overrides) => ({
    name: "Founder voice",
    description: "Shares practical lessons on AI and building software products.",
    identity: {
        role: "Co-founder of a B2B software startup",
        targetAudience: "Founders and engineering leads",
        tone: "professional",
        language: "English",
        customInstructions: "Short paragraphs. One clear takeaway per post. No hashtags spam.",
    },
    research: {
        topics: ["AI", "developer tools", "startups"],
        keywords: ["AI"],
        excludedTopics: ["crypto"],
        feedUrls: ["https://hnrss.org/frontpage", "https://techcrunch.com/feed/"],
        freshnessHours: 48,
        minSourceCount: 2,
    },
    publishing: {
        accountIds: ["linkedin"],
        postsPerDay: 1,
        timezone: "Asia/Kolkata",
        postingWindows: [{ start: "09:00", end: "11:00" }, { start: "17:00", end: "18:30" }],
        approvalMode: "manual",
        allowImages: false,
    },
    ai: { modelProfile: "balanced", monthlyCreditLimit: 1000 },
    ...overrides,
});

const ABOUT_COMPANY = `# About us
We are LinkedLoom Labs, a small team building tools that help founders keep a consistent LinkedIn presence.

## Voice
Friendly, direct and practical. We share what we learned, including mistakes.`;

// The emulator writes the export to a temp folder in its working directory (functions/) and then
// moves it. On Windows the Functions emulator's file watcher can lock that folder, so the move fails
// with EPERM even though the export is complete. Then copy the finished export ourselves.
async function saveSnapshot() {
    const res = await fetch(`http://${HOST}:${PORTS.hub}/_admin/export`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: SNAPSHOT_DIR, initiatedBy: "seed" }),
    });
    if (res.ok) return;
    const body = await res.text();
    let message = body;
    try {
        message = JSON.parse(body).message ?? body;
    } catch {}
    const tmp = message.match(/rename '([^']+firebase-export-[^']+)'/)?.[1];
    if (!tmp || !fs.existsSync(path.join(tmp, "firebase-export-metadata.json"))) fail(`export failed: ${res.status} ${body}`);
    fs.rmSync(SNAPSHOT_DIR, { recursive: true, force: true });
    fs.cpSync(tmp, SNAPSHOT_DIR, { recursive: true });
    try {
        fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    } catch {
        console.warn(`  could not delete the temp folder ${tmp}; delete it after stopping the emulators`);
    }
}

async function main() {
    if (!(await emulatorsRunning())) {
        fail(`the emulators are not running. Start them first (npm run emulators:fresh) and wait for "All emulators ready".`);
    }

    const { initializeApp: initAdmin } = await import("firebase-admin/app");
    const { getAuth: adminAuth } = await import("firebase-admin/auth");
    const { getFirestore: adminDb } = await import("firebase-admin/firestore");
    initAdmin({ projectId });
    const auth = adminAuth();
    const db = adminDb();

    if (reset) {
        step("Wiping emulator Auth and Firestore");
        await wipe();
    } else if (await auth.getUserByEmail(EMAIL).catch(() => null)) {
        fail(`${EMAIL} already exists. Run "npm run seed:reset" to wipe and seed again.`);
    }

    step(`Creating ${EMAIL} (admin)`);
    const user = await auth.createUser({ email: EMAIL, password: PASSWORD, displayName: NAME, emailVerified: true });
    await auth.setCustomUserClaims(user.uid, { admin: true });
    await db.doc(`users/${user.uid}`).set({ uid: user.uid, email: EMAIL, displayName: NAME, createdAt: new Date() });

    // Fake connection so "Approve & schedule" works. Publishing with it fails at LinkedIn (fake token),
    // which keeps local tests from posting. Reconnect in Settings to use a real account.
    step("Adding a placeholder LinkedIn connection (not a real account)");
    await db.doc(`users/${user.uid}/connections/linkedin`).set({
        provider: "linkedin",
        providerUserId: "seed-placeholder",
        accessToken: "seed-placeholder-token",
        refreshToken: null,
        expiresAt: daysFromNow(60),
        refreshExpiresAt: null,
        name: "Demo User (placeholder LinkedIn)",
        email: EMAIL,
        picture: null,
        createdAt: new Date(),
        updatedAt: new Date(),
    });

    // Everything Autopilot-related goes through the real callables, so the data matches the current code.
    const { initializeApp } = await import("firebase/app");
    const { getAuth, connectAuthEmulator, signInWithEmailAndPassword } = await import("firebase/auth");
    const { getFunctions, connectFunctionsEmulator, httpsCallable } = await import("firebase/functions");
    const app = initializeApp({ projectId, apiKey: "seed-fake-api-key" }, "seed");
    const clientAuth = getAuth(app);
    connectAuthEmulator(clientAuth, `http://${HOST}:${PORTS.auth}`, { disableWarnings: true });
    const fns = getFunctions(app);
    connectFunctionsEmulator(fns, HOST, PORTS.functions);
    await signInWithEmailAndPassword(clientAuth, EMAIL, PASSWORD);
    const call = async (name, data) => {
        try {
            return (await httpsCallable(fns, name, { timeout: 300_000 })(data)).data;
        } catch (e) {
            throw new Error(`${name}: ${e.message}`);
        }
    };

    step("Turning Autopilot on (creates the workspace and 200 trial credits)");
    await call("setAutopilotEnabled", { enabled: true });

    step('Creating persona "Founder voice" (active)');
    const founder = await call("createPersona", persona());

    step('Creating persona "Tech explainer" (paused)');
    const explainer = await call("createPersona", persona({
        name: "Tech explainer",
        description: "Explains new developer tools in plain language.",
        identity: { ...persona().identity, role: "Senior software engineer", targetAudience: "Developers", tone: "technical" },
        research: { ...persona().research, topics: ["developer tools", "open source"], feedUrls: ["https://hnrss.org/frontpage"], minSourceCount: 1 },
    }));
    await call("setPersonaStatus", { personaId: explainer.id, status: "paused" });

    step("Adding company context file about-company.md (all personas)");
    await call("addContextDoc", { name: "about-company.md", text: ABOUT_COMPANY, personaId: null });

    step("Adding sample posts (draft, scheduled, published)");
    const post = (data) => db.collection("posts").add({ platforms: ["linkedin"], source: "manual", user_id: user.uid, createdAt: new Date(), updatedAt: new Date(), ...data });
    await post({ status: "DRAFT", content: "Draft: three things we changed after talking to 30 customers.", topic: "Customer research", tone: "professional" });
    await post({ status: "SCHEDULED", content: "We moved our standups to async. Here's what happened after a month.", scheduledFor: daysFromNow(2), topic: "Team habits", tone: "professional" });
    await post({ status: "PUBLISHED", content: "Shipping small and often beat our quarterly big-bang releases.", scheduledFor: daysFromNow(-3), publishedAt: daysFromNow(-3), views: 1240, likes: 48, comments: 9, shares: 3, topic: "Shipping", tone: "professional" });

    step("Generating demo drafts for the approval inbox (uses the AI provider)");
    try {
        await call("runPersonaDemo", { personaId: founder.id });
    } catch (e) {
        console.warn(`  skipped: ${e.message}\n  (No AI key, or AI_PROVIDER_MOCK missing? The rest of the seed is fine.)`);
    }

    step(`Saving snapshot to ${SNAPSHOT_DIR}`);
    await saveSnapshot();

    console.log(`\nDone. Log in at http://localhost:3000/login with ${EMAIL} / ${PASSWORD}`);
    console.log(`From now on start the emulators with "npm run emulators" to begin from this state.`);
    process.exit(0);
}

main().catch((e) => fail(e.message));
