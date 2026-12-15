/**
 * Ask LinkedLoom assistant panel: keyboard use, the confirm-first card, focus handling, and axe in light and dark.
 * The emulators run a mock model; a "[mock:tool name {json}]" marker in a message scripts the tool calls
 * (functions/src/ai-core/providers/mock.ts), so no AI key is needed. Needs NEXT_PUBLIC_AUTOPILOT_ENABLED=true.
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect } from "./support/fixtures";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const launcher = (page: Page) => page.getByRole("button", { name: "Ask LinkedLoom" });
const panel = (page: Page) => page.getByRole("dialog", { name: "Ask LinkedLoom" });
const composer = (page: Page) => page.getByRole("textbox", { name: "Message Ask LinkedLoom" });

async function openPanel(page: Page) {
    await page.goto("/dashboard");
    await page.getByRole("heading", { level: 1 }).waitFor();
    await launcher(page).click();
    await expect(panel(page)).toBeVisible();
}

async function send(page: Page, text: string) {
    await composer(page).fill(text);
    await page.keyboard.press("Enter");
}

async function expectNoAxeViolations(page: Page) {
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).exclude("nextjs-portal").analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

test.describe("Ask LinkedLoom panel", () => {
    test("opens as a labelled dialog and Escape returns focus to the launcher", async ({ signedIn: page }) => {
        await openPanel(page);
        await expect(panel(page).getByText("Anything that publishes asks you to confirm first.")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(panel(page)).toBeHidden();
        await expect(launcher(page)).toBeFocused();
    });

    test("a message is sent with Enter, Shift+Enter adds a line, and the reply is announced and shown", async ({ signedIn: page }) => {
        await openPanel(page);
        await composer(page).fill("first line");
        await page.keyboard.press("Shift+Enter");
        await page.keyboard.type("second line");
        await expect(composer(page)).toHaveValue("first line\nsecond line");

        await composer(page).fill("what do I have? [mock:tool listPosts]");
        await page.keyboard.press("Enter");
        await expect(panel(page).getByText("Mock reply after 1 tool result(s).")).toBeVisible();
        await expect(panel(page).getByRole("link", { name: /Open Posts/ })).toBeVisible();
        // The composer is usable again right away.
        await expect(composer(page)).toBeFocused();
    });

    test("a confirm-first action shows a card, takes focus, and Cancel changes nothing", async ({ signedIn: page }) => {
        await openPanel(page);
        await send(page, "[mock:tool stopAutopilot]");

        const card = panel(page).getByRole("group", { name: "Stop all Autopilot activity" });
        await expect(card).toBeVisible();
        await expect(card.getByText(/Research runs, scheduled research and Autopilot approvals stop/)).toBeVisible();
        await expect(card.getByRole("button", { name: "Confirm" })).toBeFocused();

        // Keyboard only: Tab to Cancel and press Enter.
        await page.keyboard.press("Tab");
        await expect(card.getByRole("button", { name: "Cancel" })).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(panel(page).getByText("Cancelled. Nothing was changed.").first()).toBeVisible();
        await expect(card.getByRole("button", { name: "Confirm" })).toHaveCount(0);
        await expect(composer(page)).toBeFocused();
    });

    test("Confirm runs the action once, then Autopilot can be turned back on", async ({ signedIn: page }) => {
        await openPanel(page);
        await send(page, "[mock:tool stopAutopilot]");
        const card = panel(page).getByRole("group", { name: "Stop all Autopilot activity" });
        await card.getByRole("button", { name: "Confirm" }).click();
        await expect(panel(page).getByText("Autopilot is stopped.")).toBeVisible();
        await expect(card.getByText("Confirmed")).toBeVisible();
        await expect(card.getByRole("button", { name: "Confirm" })).toHaveCount(0);

        await send(page, "[mock:tool turnOnAutopilot]");
        await expect(panel(page).getByText("Mock reply after 1 tool result(s).").last()).toBeVisible();
    });

    test("a new message replaces a card that was still waiting, and New chat starts clean", async ({ signedIn: page }) => {
        await openPanel(page);
        await send(page, "[mock:tool stopAutopilot]");
        const card = panel(page).getByRole("group", { name: "Stop all Autopilot activity" });
        await expect(card.getByRole("button", { name: "Confirm" })).toBeVisible();

        await send(page, "never mind, how does scheduling work?");
        await expect(card.getByText("No longer waiting: you sent a new message.")).toBeVisible();
        await expect(card.getByRole("button", { name: "Confirm" })).toHaveCount(0);

        await panel(page).getByRole("button", { name: "New chat" }).click();
        await expect(panel(page).getByText("never mind, how does scheduling work?")).toHaveCount(0);
        await expect(panel(page).getByText(/Ask how LinkedLoom works/)).toBeVisible();
    });

    test("the conversation survives a reload of the tab", async ({ signedIn: page }) => {
        await openPanel(page);
        await send(page, "remember this [mock:tool listPosts]");
        await expect(panel(page).getByText("Mock reply after 1 tool result(s).")).toBeVisible();

        await page.reload();
        await page.getByRole("heading", { level: 1 }).waitFor();
        await launcher(page).click();
        await expect(panel(page).getByText("remember this")).toBeVisible();
        await expect(panel(page).getByText("Mock reply after 1 tool result(s).")).toBeVisible();
    });

    test("axe finds nothing with the panel open and a confirmation card showing @themes", async ({ signedIn: page }) => {
        await openPanel(page);
        await expectNoAxeViolations(page);
        await send(page, "[mock:tool stopAutopilot]");
        await expect(panel(page).getByRole("group", { name: "Stop all Autopilot activity" })).toBeVisible();
        await expectNoAxeViolations(page);
    });

    test("fits a narrow screen without sideways scrolling @narrow", async ({ signedIn: page }) => {
        await openPanel(page);
        await send(page, "[mock:tool stopAutopilot]");
        await expect(panel(page).getByRole("button", { name: "Confirm" })).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(1);
    });
});
