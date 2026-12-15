/**
 * Phase 6: Content Studio, keyboard only. Nothing is published: Publish now is opened and cancelled; scheduling writes
 * to the local emulator only.
 */
import AxeBuilder from "@axe-core/playwright";
import { test, expect, focused } from "./support/fixtures";
import { setUserLinkedIn } from "./support/emulator";

// 1×1 PNG for the file-picker upload (goes to the Storage emulator).
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkaPhfDwAEhwH+cXbN2wAAAABJRU5ErkJggg==", "base64");

test.describe("Content Studio", () => {
    test("Post text is the first stop after the heading, and manual writing needs no AI fields", async ({ signedIn: page }) => {
        // Hide the "Verify your email" notice (as its Hide button would) so the editor's own order is what's tested.
        await page.evaluate(() => sessionStorage.setItem("ll_hidden_notices", JSON.stringify({ verify: true })));
        await page.goto("/create");
        await page.getByRole("heading", { level: 1, name: "Content Studio" }).waitFor();
        await page.getByRole("link", { name: "Skip to main content" }).focus();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Tab");
        const post = page.getByRole("textbox", { name: "Post text" });
        await expect(post).toBeFocused();

        // Disabled actions explain themselves.
        await expect(page.getByText("Add post text to save, schedule or publish.")).toBeVisible();
        await expect(page.getByRole("button", { name: "Save draft" })).toBeDisabled();

        await page.keyboard.type("First line.");
        await page.keyboard.press("Enter"); // a new line, never a submit or publish
        await page.keyboard.type("Second line.");
        await expect(post).toHaveValue("First line.\nSecond line.");
        await expect(page.getByRole("button", { name: "Save draft" })).toBeEnabled();
        await expect(page.getByRole("alertdialog")).toHaveCount(0);
        // Live preview mirrors the text and is clearly a preview with no tab stops of its own.
        const preview = page.getByRole("region", { name: "LinkedIn preview" });
        await expect(preview.getByText("Second line.")).toBeVisible();
        const previewStops = await preview.evaluate((el) => el.querySelectorAll('a[href], button, input, textarea, select, [tabindex]:not([tabindex="-1"])').length);
        expect(previewStops).toBe(0);
    });

    test("Write with AI is an optional disclosure; its mode choice works with arrow keys", async ({ signedIn: page }) => {
        await page.goto("/create");
        const toggle = page.getByRole("button", { name: /Write with AI/ });
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await toggle.press("Enter");
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        const group = page.getByRole("radiogroup", { name: "What should AI do?" });
        const checked = group.getByRole("radio", { checked: true });
        await checked.focus();
        const before = await checked.innerText();
        await page.keyboard.press("ArrowRight");
        const now = group.getByRole("radio", { checked: true });
        await expect(now).toBeFocused();
        await expect(now).not.toHaveText(before);
        await expect(group.locator('[role="radio"][tabindex="0"]')).toHaveCount(1);
    });

    test("an image can be added with the file picker and removed by keyboard", async ({ signedIn: page }) => {
        await page.goto("/create");
        const chooser = page.waitForEvent("filechooser");
        await page.getByRole("button", { name: "Upload image" }).press("Enter");
        await (await chooser).setFiles({ name: "pixel.png", mimeType: "image/png", buffer: PIXEL });
        await expect(page.getByText("Image added.")).toBeVisible();
        const image = page.getByRole("img", { name: "Image attached to this post" });
        await expect(image).toBeVisible();
        await page.getByRole("button", { name: "Remove image" }).press("Enter");
        await expect(image).toHaveCount(0);
    });

    test("scheduling by keyboard shows the time zone and lands in Posts", async ({ signedIn: page }) => {
        const text = `Keyboard-scheduled post ${Date.now()}`;
        await page.goto("/create");
        await page.getByRole("textbox", { name: "Post text" }).fill(text);
        await page.getByRole("button", { name: "Schedule post" }).press("Enter");
        const panel = page.getByRole("region", { name: "Publish date and time" });
        await expect(panel.getByText(/Times are in /)).toBeVisible();

        await panel.getByRole("button", { name: /Pick a date|Date/ }).press("Enter");
        const grid = page.getByRole("grid");
        await grid.locator('button[tabindex="0"]').focus();
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("Enter");
        for (const [name, value] of [["Hour", "10"], ["Minute", "30"], ["AM or PM", "AM"]]) {
            await panel.getByRole("combobox", { name }).press("Enter");
            await page.getByRole("option", { name: value, exact: true }).press("Enter");
        }
        const confirm = panel.getByRole("button", { name: /^Schedule for / });
        await expect(confirm).toBeEnabled();
        await confirm.press("Enter");
        await expect(page).toHaveURL(/\/schedule\?tab=scheduled/);
        await expect(page.getByText(text, { exact: true })).toBeVisible();
    });

    test("leaving with unsaved text asks to save or discard; an empty editor never asks", async ({ signedIn: page }) => {
        await page.goto("/create");
        const post = page.getByRole("textbox", { name: "Post text" });
        const nav = page.getByRole("navigation").getByRole("link", { name: "Posts" }).first();

        // Nothing typed: no prompt.
        await nav.click();
        await expect(page).toHaveURL(/\/schedule/);
        await expect(page.getByRole("alertdialog")).toHaveCount(0);

        // Typed text: the link is held back and the dialog offers three ways out.
        await page.goto("/create");
        const text = `Unsaved guard ${Date.now()}`;
        await post.fill(text);
        await page.getByRole("navigation").getByRole("link", { name: "Posts" }).first().click();
        const dialog = page.getByRole("alertdialog", { name: "You have unsaved changes" });
        await expect(dialog).toBeVisible();
        await expect(page).toHaveURL(/\/create/);
        await expect(dialog.getByRole("button", { name: "Keep editing" })).toBeFocused();

        // Keep editing: stays on the page with the text intact.
        await dialog.getByRole("button", { name: "Keep editing" }).press("Enter");
        await expect(dialog).toHaveCount(0);
        await expect(post).toHaveValue(text);

        // Save draft: saves, then carries on to the page that was clicked.
        await page.getByRole("navigation").getByRole("link", { name: "Posts" }).first().click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Save draft" }).click();
        await expect(page).toHaveURL(/\/schedule/);
    });

    test("Discard leaves without saving", async ({ signedIn: page }) => {
        await page.goto("/create");
        await page.getByRole("textbox", { name: "Post text" }).fill(`Throwaway ${Date.now()}`);
        await page.getByRole("navigation").getByRole("link", { name: "Posts" }).first().click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Discard changes" }).click();
        await expect(page).toHaveURL(/\/schedule/);
    });

    test("Publish now asks for confirmation (cancelled here) and explains a missing connection", async ({ signedIn: page, seeded }) => {
        await page.goto("/create");
        await page.getByRole("textbox", { name: "Post text" }).fill("Confirmation check, never published.");
        const publish = page.getByRole("button", { name: "Publish now" });
        await publish.press("Enter");
        const dialog = page.getByRole("alertdialog", { name: "Publish to LinkedIn now?" });
        await expect(dialog.getByText(/posts it on your LinkedIn profile right away/)).toBeVisible();
        await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(publish).toBeFocused();

        await setUserLinkedIn(seeded.user, null);
        try {
            await page.reload();
            await page.getByRole("textbox", { name: "Post text" }).fill("Still here after connecting.");
            await expect(page.getByRole("button", { name: "Publish now" })).toBeDisabled();
            await expect(page.getByText(/To publish now, connect LinkedIn/)).toBeVisible();
            await expect(page.getByRole("button", { name: "Save draft" })).toBeEnabled();
        } finally {
            await setUserLinkedIn(seeded.user, seeded.user.displayName);
        }
    });

    test("axe @themes", async ({ signedIn: page }) => {
        await page.goto("/create");
        await page.getByRole("textbox", { name: "Post text" }).fill("Preview text for the accessibility scan.");
        await page.getByRole("button", { name: /Write with AI/ }).press("Enter");
        await page.waitForTimeout(500);
        const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 5).map((n) => `${n.target.join(" ")} ${JSON.stringify(n.any[0]?.data ?? "").slice(0, 120)}`).join(" | ")}`)).toEqual([]);
        expect((await focused(page)).tag).not.toBe("");
    });
});
