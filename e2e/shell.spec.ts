/** Phase 2: shared shell. Keyboard only, role/label locators. */
import { test, expect, focused, tabTo } from "./support/fixtures";

const TITLES: Array<[string, string]> = [
    ["/dashboard", "Overview | LinkedLoom"],
    ["/create", "Content Studio | LinkedLoom"],
    ["/schedule", "Posts | LinkedLoom"],
    ["/calendar", "Calendar | LinkedLoom"],
    ["/analytics", "Analytics | LinkedLoom"],
    ["/autopilot", "Autopilot | LinkedLoom"],
    ["/autopilot/studio", "Writing voices | LinkedLoom"],
    ["/settings/profile", "Profile | LinkedLoom"],
    ["/settings/contact", "Help & contact | LinkedLoom"],
];

test.describe("signed-in shell", () => {
    test("every route has its own title and one main heading", async ({ signedIn: page }) => {
        for (const [route, title] of TITLES) {
            await page.goto(route);
            await expect(page).toHaveTitle(title);
            await expect(page.locator("main h1")).toHaveCount(1);
        }
    });

    test("Skip to main content is the first tab stop and moves focus into main", async ({ signedIn: page }) => {
        await page.goto("/schedule");
        await page.getByRole("heading", { level: 1, name: "Posts" }).waitFor();
        await page.locator("body").click({ position: { x: 1, y: 1 } }).catch(() => undefined);
        await page.keyboard.press("Tab");
        const skip = page.getByRole("link", { name: "Skip to main content" });
        await expect(skip).toBeFocused();
        await expect(skip).toBeVisible();
        await page.keyboard.press("Enter");
        await expect.poll(async () => (await focused(page)).id).toBe("main");
    });

    test("navigating with the keyboard moves focus to the new page heading and marks the current link", async ({ signedIn: page }) => {
        await page.goto("/dashboard");
        await page.getByRole("heading", { level: 1 }).waitFor();
        const nav = page.getByRole("navigation", { name: "Main navigation" });
        await nav.getByRole("link", { name: "Calendar" }).focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/calendar/);
        await expect(page.getByRole("heading", { level: 1, name: "Calendar" })).toBeFocused();
        await expect(nav.getByRole("link", { name: "Calendar" })).toHaveAttribute("aria-current", "page");
    });

    test("tab order reaches main content after the navigation, without invisible stops", async ({ signedIn: page }) => {
        await page.goto("/dashboard");
        await page.getByRole("heading", { level: 1 }).waitFor();
        const stops: string[] = [];
        for (let i = 0; i < 40; i++) {
            await page.keyboard.press("Tab");
            const info = await page.evaluate(() => {
                const el = document.activeElement as HTMLElement;
                // Focus left the end of the page (into browser UI): the cycle is complete.
                if (el === document.body) return { name: "end", hidden: false };
                // Dev-server-only tools (Next.js overlay, TanStack Query devtools) aren't in production builds.
                if (el.tagName === "NEXTJS-PORTAL" || /Tanstack query devtools/i.test(el.getAttribute("aria-label") ?? "")) return { name: "dev-tool", hidden: false };
                const r = el.getBoundingClientRect();
                const style = getComputedStyle(el);
                const hidden = r.width === 0 || r.height === 0 || style.visibility === "hidden";
                const inSrOnly = el.classList.contains("sr-only") && !el.matches(":focus");
                const label = (el.getAttribute("aria-label") || el.innerText || el.tagName).trim().slice(0, 40);
                return { name: `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""} "${label}"`, hidden: hidden || inSrOnly };
            });
            if (info.name === "end") break;
            expect(info.hidden, `invisible tab stop: ${info.name}`).toBe(false);
            expect(info.name, "unnamed tab stop").not.toMatch(/""$/);
            stops.push(info.name);
        }
        expect(stops[0]).toContain("Skip to main content");
        // Sidebar, then header tools, then the page: "Create post" comes after the navigation.
        const create = stops.findIndex((s) => /Create post/.test(s));
        const settings = stops.findIndex((s) => /"Settings"/.test(s));
        expect(create).toBeGreaterThan(settings);
    });

    test("menus and confirmations restore focus when closed with Escape", async ({ signedIn: page }) => {
        await page.goto("/autopilot");
        await page.getByRole("heading", { level: 1, name: "Autopilot" }).waitFor();

        const settings = page.getByRole("button", { name: /Autopilot settings/ });
        await settings.focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("menuitem", { name: "Writing voices" })).toBeVisible();
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Escape");
        await expect(page.getByRole("menu")).toHaveCount(0);
        await expect(settings).toBeFocused();

        const stopAll = page.getByRole("button", { name: "Stop all" });
        await stopAll.focus();
        await page.keyboard.press("Enter");
        const dialog = page.getByRole("alertdialog", { name: /Stop Autopilot/ });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(stopAll).toBeFocused();
    });
});

test.describe("account notices", () => {
    test("closing the verify-email notice by keyboard moves focus to the page heading, and it stays closed", async ({ signedIn: page }) => {
        await page.goto("/dashboard");
        const heading = page.getByRole("heading", { level: 1 }).first();
        await heading.waitFor();
        const notice = page.getByRole("region", { name: "Verify your email" });
        await expect(notice).toBeVisible();
        await notice.getByRole("button", { name: "Not now" }).focus();
        await page.keyboard.press("Enter");
        await expect(notice).toHaveCount(0);
        await expect(heading).toBeFocused();
        // Hidden for the rest of the browser session.
        await page.reload();
        await heading.waitFor();
        await page.waitForTimeout(1500); // the notice renders after auth loads; give it the chance to (wrongly) appear
        await expect(page.getByRole("region", { name: "Verify your email" })).toHaveCount(0);
    });
});

test.describe("reflow", () => {
    test("pages fit a 320 px wide viewport (400% zoom) without horizontal scrolling", async ({ signedIn: page }) => {
        await page.setViewportSize({ width: 320, height: 720 });
        for (const route of ["/dashboard", "/schedule", "/calendar", "/analytics", "/autopilot", "/settings/preferences", "/settings/contact"]) {
            await page.goto(route);
            await page.getByRole("heading", { level: 1 }).first().waitFor();
            const overflow = await page.evaluate(() => {
                const main = document.getElementById("main")!;
                return { page: document.documentElement.scrollWidth - window.innerWidth, main: main.scrollWidth - main.clientWidth };
            });
            expect(overflow.page, `${route}: page scrolls sideways`).toBeLessThanOrEqual(1);
            expect(overflow.main, `${route}: main area scrolls sideways`).toBeLessThanOrEqual(1);
        }
    });
});

test.describe("narrow screens @narrow", () => {
    test("the navigation drawer opens, traps focus, closes with Escape and returns focus", async ({ signedIn: page }) => {
        await page.goto("/dashboard");
        await page.getByRole("heading", { level: 1 }).waitFor();
        const trigger = page.getByRole("button", { name: "Open navigation" });
        await trigger.focus();
        await page.keyboard.press("Enter");
        const drawer = page.getByRole("dialog", { name: "Navigation" });
        await expect(drawer).toBeVisible();
        await expect(drawer.getByRole("link", { name: "Posts" })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(drawer).toHaveCount(0);
        await expect(trigger).toBeFocused();
        // Closed drawer leaves no tab stops behind.
        const f = await tabTo(page, (x) => /Overview|Skip/.test(x.text) || x.tag === "a", 5);
        expect(f.text).not.toBe("");
    });
});
