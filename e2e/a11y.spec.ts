/**
 * axe-core (WCAG 2.0/2.1/2.2 A + AA rules) on representative routes and open states. Fails on any violation.
 * Content Studio's live preview is excluded until the editor phase (see the Accessibility section of docs/DESIGN.md).
 * A clean axe run is necessary, not sufficient: keyboard and screen-reader checks live in the other specs.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect } from "./support/fixtures";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function scan(page: Page, exclude: string[] = []) {
    let builder = new AxeBuilder({ page }).withTags(TAGS);
    for (const selector of exclude) builder = builder.exclude(selector);
    const { violations } = await builder.analyze();
    // Full details (selectors, colours, ratios) for fixing, next to the other Playwright output.
    const detail = violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => ({
            target: n.target.join(" "),
            html: n.html.slice(0, 160),
            data: (n.any[0]?.data ?? null) as unknown,
        })),
    }));
    if (detail.length) {
        const file = test.info().outputPath("axe-violations.json");
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, JSON.stringify({ url: page.url(), violations: detail }, null, 2));
    }
    return violations.map((v) => `${v.id} (${v.impact}): ${v.help} [${v.nodes.length}] ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

async function ready(page: Page, route: string) {
    await page.goto(route);
    await page.getByRole("heading", { level: 1 }).first().waitFor();
    await page.waitForTimeout(800);
}

const PUBLIC = ["/", "/contact", "/login", "/register", "/forgot-password", "/privacy", "/terms", "/this-page-does-not-exist"];
const APP = [
    "/dashboard", "/schedule", "/calendar", "/analytics",
    "/autopilot", "/autopilot/new", "/autopilot/studio", "/settings/ai-keys", "/settings/credits",
    "/settings/profile", "/settings/preferences", "/settings/connections", "/settings/billing", "/settings/contact",
];

test.describe("axe @themes", () => {
    for (const route of PUBLIC) {
        test(`public ${route}`, async ({ page }) => {
            await ready(page, route);
            expect(await scan(page)).toEqual([]);
        });
    }

    for (const route of APP) {
        test(`app ${route}`, async ({ signedIn: page }) => {
            await ready(page, route);
            expect(await scan(page)).toEqual([]);
        });
    }

    // Test users sign up with an unverified email, so the account notice sits above every app page.
    test("account notice above app pages", async ({ signedIn: page }) => {
        await ready(page, "/dashboard");
        const notice = page.getByRole("region", { name: "Verify your email" });
        await expect(notice).toBeVisible();
        await expect(notice.getByRole("button", { name: "Resend email" })).toBeVisible();
        expect(await scan(page)).toEqual([]);
    });

    test("persona editor", async ({ signedIn: page, seeded }) => {
        await ready(page, `/autopilot/${seeded.personas.active.id}`);
        expect(await scan(page)).toEqual([]);
    });
});
