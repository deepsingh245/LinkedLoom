/**
 * Phase 4: Autopilot, keyboard + accessibility tree only. Runs in order (approving and Stop all change shared state).
 * The researched draft, voice sample, runs and LinkedIn connection come from e2e/support/emulator.ts.
 * Research is never started for real (it would call AI and fetch feeds); the dialog is checked up to Start.
 */
import AxeBuilder from "@axe-core/playwright";
import { dayKey } from "@/lib/calendar/dates";
import { test, expect, focused } from "./support/fixtures";
import { getDocFields } from "./support/emulator";

test.describe.configure({ mode: "serial" });

test.describe("Autopilot", () => {
    test("a researched draft can be found by name, opened, and its persona, sources and slot read", async ({ signedIn: page, seeded }) => {
        await page.goto("/autopilot");
        await page.getByRole("heading", { level: 1, name: "Autopilot" }).waitFor();
        // The page leads with the real number of drafts to review (the voice sample doesn't count).
        await expect(page.getByRole("heading", { name: "1 draft waiting for your review" })).toBeVisible();

        const row = page.getByRole("button", { name: /Small, specialised AI models.*Needs review/ });
        await expect(row).toContainText(seeded.personas.active.name);
        await row.focus();
        await page.keyboard.press("Enter");

        const review = page.getByRole("dialog", { name: seeded.drafts.researched.topic });
        await expect(review).toBeVisible();
        await expect(review.getByText(new RegExp(`${seeded.personas.active.name} · From research`))).toBeVisible();
        await expect(review.getByRole("heading", { name: "Post text" })).toBeVisible();
        await expect(review.getByRole("textbox", { name: "Post text" })).toHaveValue(/Small, specialised AI models/);
        await expect(review.getByRole("heading", { name: "Sources and supporting quotes (2)" })).toBeVisible();
        const source = review.getByRole("link", { name: "Small models in the editor" });
        await expect(source).toHaveAttribute("href", "https://example.com/small-models");
        await expect(review.getByText(/Latency dropped from 900 ms to 80 ms/)).toBeVisible();
        await expect(review.getByRole("heading", { name: "Schedule on LinkedIn" })).toBeVisible();
        await expect(review.getByText("Next free posting slot")).toBeVisible();
        await expect(review.getByText(/UTC\. Approving schedules it on your LinkedIn/)).toBeVisible();
        await expect(review.getByRole("button", { name: "Approve & schedule" })).toBeEnabled();

        await page.keyboard.press("Escape");
        await expect(review).toHaveCount(0);
        await expect(row).toBeFocused();
    });

    test("approving schedules a LinkedIn post, announces the time, and focus lands on the next draft", async ({ signedIn: page, seeded }) => {
        await page.goto(`/autopilot?review=${seeded.drafts.researched.id}`);
        const review = page.getByRole("dialog", { name: seeded.drafts.researched.topic });
        const approve = review.getByRole("button", { name: "Approve & schedule" });
        // Enabled once the next free slot has loaded (it stays disabled while there is nothing to approve into).
        await expect(approve).toBeEnabled();
        await approve.press("Enter");
        // Result shown in the panel and announced once (toast live region).
        await expect(review.getByText(/^Scheduled · /).first()).toBeVisible();
        await expect(page.getByText(/Scheduled on LinkedIn for /)).toBeVisible();

        const post = await getDocFields(`posts/autopilot_${seeded.drafts.researched.id}`);
        expect((post?.status as { stringValue: string }).stringValue).toBe("SCHEDULED");
        const when = new Date((post?.scheduledFor as { timestampValue: string }).timestampValue);

        await page.keyboard.press("Escape");
        // The draft left "To review", so focus moves to what took its place (the inbox heading when the tab is empty).
        await expect.poll(async () => (await focused(page)).text).toMatch(/Drafts inbox|Voice sample|hiring/i);

        await page.goto(`/calendar?date=${dayKey(when)}`);
        const queue = page.getByRole("list").filter({ hasText: "Small, specialised AI models" });
        await expect(queue.getByText(/Autopilot · reschedule in the Autopilot inbox/)).toBeVisible();
        await expect(queue.getByText("Scheduled", { exact: true })).toBeVisible();
    });

    test("a voice sample is identified as such and can't be scheduled", async ({ signedIn: page, seeded }) => {
        await page.goto("/autopilot?inbox=samples");
        const row = page.getByRole("button", { name: /hiring your first engineer.*Voice sample/i });
        await row.press("Enter");
        const review = page.getByRole("dialog", { name: seeded.drafts.voiceSample.topic });
        await expect(review.getByText(/It wasn.t researched, so it can.t be scheduled/)).toBeVisible();
        await expect(review.getByRole("button", { name: "Approve & schedule" })).toHaveCount(0);
        await expect(review.getByRole("button", { name: "Save to Posts as draft" })).toBeVisible();
        await page.keyboard.press("Escape");
    });

    test("run history shows the failed run and its reason on demand; the paused persona says so", async ({ signedIn: page, seeded }) => {
        await page.goto("/autopilot#research");
        const failed = page.getByRole("button", { name: new RegExp(`${seeded.personas.active.name}.*Failed`) }).first();
        await expect(failed).toHaveAttribute("aria-expanded", "false");
        await failed.press("Enter");
        await expect(failed).toHaveAttribute("aria-expanded", "true");
        await expect(page.getByText("No source could be fetched (test fixture).")).toBeVisible();
        await expect(page.getByRole("button", { name: new RegExp(`Run again for the ${seeded.personas.active.name} run`) })).toBeVisible();

        await expect(page.getByText("Paused · no research · Approval required")).toBeVisible();
    });

    test("Run research opens a named dialog that says nothing is published, and closes back to its menu", async ({ signedIn: page, seeded }) => {
        await page.goto("/autopilot#personas");
        const menu = page.getByRole("button", { name: `Actions for ${seeded.personas.active.name}` });
        await menu.press("Enter");
        await page.getByRole("menuitem", { name: "Run research" }).press("Enter");
        const dialog = page.getByRole("dialog", { name: `Run research for “${seeded.personas.active.name}”` });
        await expect(dialog.getByText(/Nothing is published/)).toBeVisible();
        await expect(dialog.getByRole("button", { name: "Start" })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(menu).toBeFocused();
    });

    test("axe: inbox and the open review panel", async ({ signedIn: page, seeded }) => {
        await page.goto(`/autopilot?inbox=samples&review=${seeded.drafts.voiceSample.id}`);
        await page.getByRole("dialog").waitFor();
        await page.waitForTimeout(600);
        const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    });

    test("Stop all states its effect, can be cancelled or confirmed, and shows the stopped state", async ({ signedIn: page }) => {
        await page.goto("/autopilot");
        const stopAll = page.getByRole("button", { name: "Stop all" });
        await stopAll.press("Enter");
        const dialog = page.getByRole("alertdialog", { name: "Stop Autopilot for every persona?" });
        await expect(dialog.getByText(/Posts already scheduled are not cancelled/)).toBeVisible();
        await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
        await dialog.getByRole("button", { name: "Stop all" }).press("Enter");
        await expect(page.getByText("Autopilot is stopped")).toBeVisible();
        await expect(page.getByText(/1 scheduled Autopilot post will still publish as planned/)).toBeVisible();

        await page.getByRole("button", { name: "Turn Autopilot back on" }).press("Enter");
        await expect(page.getByText("Autopilot is available")).toBeVisible();
    });
});
