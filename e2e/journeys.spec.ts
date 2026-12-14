/**
 * Phase 5: browser-agent journeys. Each step uses only what an agent can read from the rendered page: roles,
 * accessible names and visible text (no CSS selectors, DOM order or private endpoints). Runs in order.
 */
import { test, expect } from "./support/fixtures";

test.describe.configure({ mode: "serial" });

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

test.describe("browser-agent journeys", () => {
    test("find a draft awaiting review, identify its persona and sources, learn what approving does, approve, verify in the calendar", async ({ signedIn: page }) => {
        // 1. From Overview, the next action is named.
        await page.getByRole("link", { name: /Review drafts/ }).click();
        await expect(page.getByRole("heading", { level: 1, name: "Autopilot" })).toBeVisible();

        // 2. Rows say what they are: a research draft needing review vs a voice sample.
        const draft = page.getByRole("button", { name: /Needs review/ }).first();
        const draftName = (await draft.getAttribute("aria-label")) ?? (await draft.innerText());
        expect(draftName).toMatch(/Founder voice/);
        await draft.click();

        // 3. Persona, cited sources and the consequence of approving are all readable before acting.
        const review = page.getByRole("dialog");
        await expect(review.getByText(/Founder voice · From research/)).toBeVisible();
        const sources = review.getByRole("region", { name: /Sources and supporting quotes/ }).getByRole("link");
        await expect(sources).toHaveCount(2);
        const hrefs = await sources.evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href));
        expect(hrefs).toEqual(["https://example.com/small-models", "https://example.org/devtools-report"]);
        await expect(review.getByText(/Approving schedules it on your LinkedIn for this slot/)).toBeVisible();

        // 4. Approve, then read the outcome from the page.
        const approve = review.getByRole("button", { name: "Approve & schedule" });
        await expect(approve).toBeEnabled();
        await approve.click();
        const outcome = review.getByText(/^Scheduled · /).first();
        await expect(outcome).toBeVisible();
        const text = await outcome.innerText();
        const [, mon, day] = text.match(/([A-Z][a-z]{2})\w* (\d{1,2})/) ?? [];
        expect(mon && day, `can read the scheduled date from "${text}"`).toBeTruthy();
        await page.keyboard.press("Escape");

        // 5. Verify in the calendar by date, using the grid's day names.
        await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Calendar" }).click();
        const month = MONTHS.find((m) => m.startsWith(mon!))!;
        const grid = page.getByRole("grid");
        await grid.waitFor();
        const dayButton = grid.getByRole("button", { name: new RegExp(`${month} ${day},`) });
        if (!(await dayButton.isVisible())) await page.getByRole("button", { name: /next month/i }).click();
        await dayButton.click();
        const queue = page.getByRole("list").filter({ hasText: "Small, specialised AI models" });
        await expect(queue.getByText("Scheduled", { exact: true })).toBeVisible();
        await expect(queue.getByText(/Autopilot/)).toBeVisible();
    });

    test("create a manual draft and find it again in Posts", async ({ signedIn: page }) => {
        const text = `Agent check: a manual draft written ${Date.now()}.`;
        await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Content Studio" }).click();
        await page.getByRole("textbox", { name: "Post text" }).fill(text);
        await page.getByRole("button", { name: "Save draft" }).click();
        await expect(page.getByText(/Draft saved/)).toBeVisible();

        await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Posts" }).click();
        await page.getByRole("tab", { name: /^Drafts/ }).click();
        await page.getByRole("searchbox", { name: "Search posts by text" }).fill("Agent check");
        // Visible card text (the same words are also in the hidden part of the "Post actions for …" button name).
        await expect(page.getByText(text, { exact: true })).toBeVisible();
        await expect(page.getByRole("button", { name: /^Post actions for Agent check/ })).toBeVisible();
    });

    test("find the next scheduled post from Overview and confirm its status and time zone", async ({ signedIn: page, seeded }) => {
        await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Overview" }).click();
        const upcoming = page.getByRole("heading", { name: "Next scheduled post" });
        await expect(upcoming).toBeVisible();
        await page.getByRole("link", { name: /^Go to / }).first().click();
        await expect(page).toHaveURL(/\/calendar\?date=/);
        await expect(page.getByText(/posts? on this day · times in /)).toBeVisible();
        await expect(page.getByRole("list").getByText(/Scheduled/).first()).toBeVisible();
        expect(seeded.user.email).toMatch(/@linkedloom\.test$/);
    });
});
