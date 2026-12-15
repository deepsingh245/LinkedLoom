/**
 * Baseline audit (not a pass/fail gate): visits every route and records axe violations, document titles,
 * h1 count, landmark ids and skip links to e2e-audit.json. Run with:  npx playwright test e2e/audit.spec.ts --project=chromium-light
 * Pass/fail accessibility checks live in the other specs.
 */
import { writeFileSync } from "node:fs";
import { test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { emulatorsRunning, seedWorkspace } from "./support/emulator";
import { signIn } from "./support/auth";

const PUBLIC = ["/", "/contact", "/login", "/register", "/privacy", "/terms"];
const APP = [
    "/dashboard", "/create", "/schedule", "/calendar", "/analytics",
    "/autopilot", "/autopilot/new", "/autopilot/studio", "/settings/ai-keys", "/settings/credits",
    "/settings/profile", "/settings/preferences", "/settings/connections", "/settings/billing", "/settings/contact",
];

test("@audit baseline across routes", async ({ page }) => {
    test.skip(!(await emulatorsRunning()), "Firebase emulators are not running");
    test.setTimeout(15 * 60_000);
    const results: Record<string, unknown> = {};

    const inspect = async (route: string) => {
        await page.goto(route);
        // The app polls in the background, so "networkidle" never settles: wait for the page heading instead.
        await page.locator("h1").first().waitFor({ timeout: 20_000 }).catch(() => undefined);
        await page.waitForTimeout(1_000);
        const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        const meta = await page.evaluate(() => ({
            title: document.title,
            h1: [...document.querySelectorAll("h1")].map((h) => h.textContent?.trim()),
            mainId: document.querySelector("main")?.id ?? null,
            skipLink: [...document.querySelectorAll("a[href^='#']")].map((a) => a.textContent?.trim()).find((t) => /skip/i.test(t ?? "")) ?? null,
            navs: [...document.querySelectorAll("nav")].map((n) => n.getAttribute("aria-label")),
        }));
        results[route] = {
            ...meta,
            violations: axe.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, targets: v.nodes.slice(0, 4).map((n) => n.target.join(" ")) })),
        };
    };

    for (const route of PUBLIC) await inspect(route);
    const seeded = await seedWorkspace();
    await signIn(page, seeded.user);
    for (const route of APP) await inspect(route);
    await inspect(`/autopilot/${seeded.personas.active.id}`);
    await inspect(`/autopilot?review=${seeded.drafts.researched.id}`);

    writeFileSync("e2e-audit.json", JSON.stringify(results, null, 2));
});
