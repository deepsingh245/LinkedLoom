// Captures real product screenshots (light + dark) and a short approve → scheduled video for the landing page.
// Runs only against the LOCAL emulators and dev server; seeds its own account with example data (no AI calls).
//
//   1. cd functions && npm run emulators:fresh        (or npm run emulators)
//   2. npm run dev                                     (repo root, with NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true)
//   3. cd functions && npm run capture:landing
//
// Output: public/landing/*.jpg and approve-flow-{light,dark}.webm (+ posters). Login used: media@linkedloom.test

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HOST = "127.0.0.1";
const PORTS = { hub: 4400, auth: 9099, firestore: 8080, functions: 5001 };
const APP = process.env.CAPTURE_BASE_URL || "http://localhost:3000";
const EMAIL = "media@linkedloom.test";
const PASSWORD = "media-password-123";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const OUT = path.join(root, "public", "landing");
const projectId = process.env.SEED_PROJECT_ID || JSON.parse(fs.readFileSync(path.resolve(here, "..", ".firebaserc"), "utf8")).projects.default;

process.env.FIRESTORE_EMULATOR_HOST = `${HOST}:${PORTS.firestore}`;
process.env.FIREBASE_AUTH_EMULATOR_HOST = `${HOST}:${PORTS.auth}`;
process.env.GCLOUD_PROJECT = projectId;

// Playwright is a dev dependency of the web app (repo root), not of functions/.
const { chromium } = createRequire(path.join(root, "package.json"))("@playwright/test");

const step = (msg) => console.log(`- ${msg}`);
const fail = (msg) => {
    console.error(`\nCapture failed: ${msg}`);
    process.exit(1);
};

const at = (days, hour, minute = 0) => {
    const d = new Date(Date.now() + days * 86_400_000);
    d.setHours(hour, minute, 0, 0);
    return d;
};

// Example sources only (reserved example domains): the screenshots must not invent headlines from real outlets.
const DRAFTS = [
    {
        topic: "Small AI features that customers actually use",
        text: "We shipped three AI features last quarter. Only one stuck.\n\nThe one people kept using did a single boring job well: it drafted the first reply to a support ticket and showed where each fact came from.\n\nThe two that faded tried to be clever. Nobody could tell when to trust them.\n\nIf you're adding AI to a product this year, start with the most repetitive task your users already do, and show your sources.",
        hashtags: ["AI", "ProductManagement", "SaaS"],
        sources: [
            { url: "https://example.com/research/ai-feature-adoption", title: "Which AI features keep users after 90 days", domain: "example.com", quote: "Features tied to an existing daily task kept 3x more weekly users than open-ended assistants." },
            { url: "https://example.org/blog/trust-in-ai-answers", title: "Showing sources raises trust in AI answers", domain: "example.org", quote: "Participants trusted answers more when each claim linked to its source." },
        ],
        score: 92,
    },
    {
        topic: "Async standups after one month",
        text: "We replaced our daily standup with a written update a month ago.\n\nWhat changed: fewer interruptions before noon, and blockers got flagged earlier because people wrote them down instead of waiting for the call.\n\nWhat we kept: one live meeting on Mondays to plan the week together.\n\nThe lesson for us: keep the ritual that builds trust, drop the one that only reports status.",
        hashtags: ["RemoteWork", "Engineering", "Teams"],
        sources: [
            { url: "https://example.net/guides/async-standups", title: "A practical guide to async standups", domain: "example.net", quote: "Written updates let people share progress when it suits their focus time." },
            { url: "https://example.com/surveys/remote-teams-2026", title: "Remote teams survey", domain: "example.com", quote: "Teams with written check-ins reported blockers a day earlier on average." },
        ],
        score: 88,
    },
    {
        topic: "Pricing pages that convert",
        text: "We rewrote our pricing page and trial sign-ups went up.\n\nThree changes did most of the work: one recommended plan instead of four equal ones, the price for a team of five written out, and the answers to the top three sales questions right under the plans.\n\nBefore you redesign anything, read the last twenty questions your sales team got. Your pricing page should answer them.",
        hashtags: ["Startups", "Pricing", "Growth"],
        sources: [
            { url: "https://example.org/teardowns/pricing-pages", title: "What 50 B2B pricing pages have in common", domain: "example.org", quote: "Pages with a single highlighted plan converted better in most tests." },
            { url: "https://example.com/notes/sales-questions", title: "Turning sales questions into page copy", domain: "example.com", quote: "Answering objections next to the price reduced drop-off." },
        ],
        score: 85,
    },
];

async function seed() {
    const { initializeApp: initAdmin } = await import("firebase-admin/app");
    const { getAuth: adminAuth } = await import("firebase-admin/auth");
    const { getFirestore: adminDb, Timestamp, FieldValue } = await import("firebase-admin/firestore");
    initAdmin({ projectId });
    const auth = adminAuth();
    const db = adminDb();

    const old = await auth.getUserByEmail(EMAIL).catch(() => null);
    if (old) {
        step("Removing the previous media account");
        await db.recursiveDelete(db.doc(`workspaces/${old.uid}`));
        await db.recursiveDelete(db.doc(`users/${old.uid}`));
        const posts = await db.collection("posts").where("user_id", "==", old.uid).get();
        await Promise.all(posts.docs.map((d) => d.ref.delete()));
        await auth.deleteUser(old.uid);
    }

    step(`Creating ${EMAIL}`);
    const user = await auth.createUser({ email: EMAIL, password: PASSWORD, displayName: "Maya Chen", emailVerified: true });
    await db.doc(`users/${user.uid}`).set({ uid: user.uid, email: EMAIL, displayName: "Maya Chen", linkedin: "Maya Chen", createdAt: new Date() });
    await db.doc(`users/${user.uid}/connections/linkedin`).set({
        provider: "linkedin", providerUserId: "media-placeholder", accessToken: "media-placeholder-token", refreshToken: null,
        expiresAt: at(50, 12), name: "Maya Chen", email: EMAIL, picture: null, createdAt: new Date(), updatedAt: new Date(),
    });

    const { initializeApp } = await import("firebase/app");
    const { getAuth, connectAuthEmulator, signInWithEmailAndPassword } = await import("firebase/auth");
    const { getFunctions, connectFunctionsEmulator, httpsCallable } = await import("firebase/functions");
    const app = initializeApp({ projectId, apiKey: "capture-fake-api-key" }, "capture");
    const clientAuth = getAuth(app);
    connectAuthEmulator(clientAuth, `http://${HOST}:${PORTS.auth}`, { disableWarnings: true });
    const fns = getFunctions(app);
    connectFunctionsEmulator(fns, HOST, PORTS.functions);
    await signInWithEmailAndPassword(clientAuth, EMAIL, PASSWORD);
    const call = async (name, data) => (await httpsCallable(fns, name, { timeout: 120_000 })(data)).data;

    step("Creating the workspace and persona");
    await call("setAutopilotEnabled", { enabled: true });
    const persona = await call("createPersona", {
        name: "Founder voice",
        description: "Practical lessons on building B2B software with a small team.",
        identity: {
            role: "Co-founder and CEO of a B2B software startup",
            targetAudience: "Founders and product leaders at early-stage startups",
            tone: "professional",
            language: "English",
            customInstructions: "Short paragraphs. One clear takeaway. Speak from our own experience.",
        },
        research: {
            topics: ["AI in products", "remote teams", "pricing"],
            keywords: ["B2B", "SaaS"],
            excludedTopics: ["crypto", "politics"],
            feedUrls: ["https://example.com/feed.xml", "https://example.org/rss"],
            freshnessHours: 72,
            minSourceCount: 2,
        },
        publishing: {
            accountIds: ["linkedin"],
            postsPerDay: 1,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
            postingWindows: [{ start: "09:00", end: "10:30" }, { start: "17:00", end: "18:00" }],
            approvalMode: "manual",
            allowImages: false,
        },
        ai: { modelProfile: "balanced", monthlyCreditLimit: 1000 },
    });

    step("Adding sourced drafts to the approval inbox");
    const ws = db.doc(`workspaces/${user.uid}`);
    const runId = "media-run";
    for (const [i, d] of DRAFTS.entries()) {
        const id = `${runId}_${i}`;
        await ws.collection("contentItems").doc(id).set({
            id, personaId: persona.id, runId, personaVersion: 1, topic: d.topic, tone: "PROFESSIONAL",
            masterDraft: d.text, hashtags: d.hashtags, variants: { linkedin: { text: d.text, status: "draft" } },
            sources: d.sources.map((s, j) => ({ ...s, publishedAt: Timestamp.fromDate(at(-(j + 1), 8)) })),
            claims: d.sources.map((s, j) => ({ text: s.quote, supported: true, quote: s.quote, sourceId: `s${j}` })),
            fingerprint: `media-${i}`, qualityScore: d.score,
            verification: { deterministic: "passed", ai: "passed", claimsChecked: d.sources.length },
            state: "PENDING_APPROVAL", approvalStatus: "pending", version: 1,
            createdAt: Timestamp.fromDate(new Date(Date.now() - i * 60_000)), updatedAt: FieldValue.serverTimestamp(),
        });
    }

    step("Adding scheduled and published posts for the calendar");
    const post = (data) => db.collection("posts").add({ platforms: ["linkedin"], source: "manual", user_id: user.uid, createdAt: new Date(), updatedAt: new Date(), tone: "PROFESSIONAL", ...data });
    await post({ status: "SCHEDULED", content: "Three questions we ask before building any AI feature.", topic: "AI features", scheduledFor: at(1, 9, 30) });
    await post({ status: "SCHEDULED", content: "What we learned from our first 100 customer calls.", topic: "Customer research", scheduledFor: at(3, 17, 15) });
    await post({ status: "SCHEDULED", content: "Hiring our first engineer: what we got right and wrong.", topic: "Hiring", scheduledFor: at(5, 9, 45) });
    await post({ status: "PUBLISHED", content: "Shipping small and often beat our quarterly releases.", topic: "Shipping", scheduledFor: at(-2, 9, 30), publishedAt: at(-2, 9, 31), views: 1840, likes: 62, comments: 11, shares: 4 });
    await post({ status: "PUBLISHED", content: "Why we write a one-page memo before every new feature.", topic: "Writing", scheduledFor: at(-4, 17, 10), publishedAt: at(-4, 17, 11), views: 960, likes: 31, comments: 5, shares: 2 });

    return { personaId: persona.id };
}

async function login(page) {
    await page.goto(`${APP}/login`);
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 60_000 });
}

// Dev-only overlays (query devtools button, Next.js dev badge) must not appear in marketing images.
const HIDE_DEV_UI = ".tsqd-parent-container, .tsqd-open-btn-container, nextjs-portal, [data-nextjs-toast] { display: none !important; }";

/** Wait until the drawer's approve button is enabled (the next free slot has loaded). */
async function slotReady(page) {
    const button = page.getByRole("button", { name: /Approve & schedule/ }).first();
    for (let i = 0; i < 60 && !(await button.isEnabled().catch(() => false)); i++) await page.waitForTimeout(500);
}

/** Screenshot the main content area (or `target`, e.g. an open drawer) at a fixed height, as JPEG. */
async function shot(page, url, file, { waitFor, height = 820, scrollTo, before, target = "#main" } = {}) {
    await page.goto(`${APP}${url}`);
    await page.addStyleTag({ content: HIDE_DEV_UI });
    if (waitFor) await page.getByText(waitFor, { exact: false }).first().waitFor({ timeout: 60_000 }).catch(() => console.warn(`  (did not see "${waitFor}" on ${url}; capturing anyway)`));
    if (scrollTo) await page.locator(scrollTo).first().scrollIntoViewIfNeeded();
    if (before) await before(page);
    await page.waitForTimeout(800); // let fonts, images and transitions settle
    const box = await page.locator(target).first().boundingBox();
    if (!box) throw new Error(`${target} not found on ${url}`);
    await page.screenshot({ path: path.join(OUT, file), type: "jpeg", quality: 84, clip: { x: box.x, y: box.y, width: box.width, height: Math.min(height, box.height) } });
    step(`saved public/landing/${file}`);
}

async function capture({ personaId }) {
    fs.mkdirSync(OUT, { recursive: true });
    const browser = await chromium.launch();
    try {
        for (const scheme of ["light", "dark"]) {
            const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: scheme, reducedMotion: "reduce" });
            const page = await context.newPage();
            await login(page);
            await shot(page, `/autopilot/${personaId}`, `persona-${scheme}.jpg`, { waitFor: "Founder voice" });
            await shot(page, "/autopilot#approval", `approval-${scheme}.jpg`, {
                waitFor: DRAFTS[0].topic,
                height: 900,
                target: "[role=dialog]",
                // Open the first draft: the drawer shows the text, the next free slot and the sources.
                before: async (p) => {
                    await p.getByText(DRAFTS[0].text.split("\n")[0]).first().click();
                    await p.getByRole("dialog").waitFor();
                    await slotReady(p);
                },
            });
            await shot(page, "/calendar", `calendar-${scheme}.jpg`, {
                waitFor: "Next scheduled post",
                // Today may be empty: jump to the day of the next scheduled post.
                before: async (p) => {
                    await p.getByRole("button", { name: /^Go to / }).first().click().catch(() => undefined);
                    await p.waitForTimeout(800);
                },
            });
            await context.close();
        }

        // One clip per theme. Each run approves a different draft (the light run schedules the second one).
        for (const [scheme, draft] of [["light", DRAFTS[1]], ["dark", DRAFTS[2]]]) {
            step(`Recording the approve → scheduled flow (${scheme})`);
            const videoDir = path.join(OUT, ".video-tmp");
            fs.rmSync(videoDir, { recursive: true, force: true });
            const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: scheme, recordVideo: { dir: videoDir, size: { width: 1280, height: 800 } } });
            const page = await context.newPage();
            await login(page);
            await page.goto(`${APP}/autopilot#approval`);
            await page.addStyleTag({ content: HIDE_DEV_UI });
            const row = page.getByText(draft.text.split("\n")[0]).first();
            await row.waitFor({ timeout: 60_000 });
            await row.scrollIntoViewIfNeeded();
            await page.waitForTimeout(1200);
            await row.click();
            await page.getByRole("dialog").waitFor();
            await slotReady(page);
            await page.waitForTimeout(1500);
            // "Approve & schedule" puts the draft straight into the persona's next free slot.
            await page.getByRole("button", { name: /Approve & schedule/ }).first().click();
            await page.getByText(/Scheduled on LinkedIn/i).first().waitFor({ timeout: 30_000 }).catch(() => undefined);
            await page.waitForTimeout(3000);
            await page.screenshot({ path: path.join(OUT, `approve-flow-${scheme}.jpg`), type: "jpeg", quality: 84 });
            const video = page.video();
            await context.close();
            fs.copyFileSync(await video.path(), path.join(OUT, `approve-flow-${scheme}.webm`));
            fs.rmSync(videoDir, { recursive: true, force: true });
            step(`saved public/landing/approve-flow-${scheme}.webm and approve-flow-${scheme}.jpg`);
        }
    } finally {
        await browser.close();
    }
}

async function main() {
    const hub = await fetch(`http://${HOST}:${PORTS.hub}/emulators`).then((r) => r.json()).catch(() => null);
    if (!hub || !["auth", "firestore", "functions"].every((e) => e in hub)) fail("start the emulators first (cd functions && npm run emulators:fresh).");
    if (!(await fetch(APP).then((r) => r.ok).catch(() => false))) fail(`the app isn't answering at ${APP}. Run npm run dev in the repo root.`);
    const seeded = await seed();
    await capture(seeded);
    console.log("\nDone. Review the files in public/landing/ before committing.");
}

main().catch((e) => fail(e?.stack || String(e)));
