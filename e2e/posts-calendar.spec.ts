/**
 * Phase 3: Posts, Calendar and scheduling, keyboard only (mouse untouched), role/label/text locators.
 * Content Studio is covered separately (editor phase).
 */
import { dayKey } from "@/lib/calendar/dates";
import { test, expect, focused } from "./support/fixtures";
import { getDocFields, setUserLinkedIn, type SeededWorkspace } from "./support/emulator";

/** Where the seeded scheduled post sits now (another test may have rescheduled it). */
async function scheduledAt(seeded: SeededWorkspace): Promise<Date> {
    const fields = await getDocFields(`posts/${seeded.posts.scheduled}`);
    const ts = (fields?.scheduledFor as { timestampValue?: string } | undefined)?.timestampValue;
    return ts ? new Date(ts) : seeded.scheduledAt;
}

test.describe("Posts", () => {
    test("search announces the result count and keeps focus in the search box", async ({ signedIn: page, seeded }) => {
        await page.goto("/schedule");
        await page.getByRole("heading", { level: 1, name: "Posts" }).waitFor();
        const search = page.getByRole("searchbox", { name: "Search posts by text" });
        await search.focus();
        await page.keyboard.type("standups");
        await expect(page.getByText(/1 post matching “standups”/)).toBeVisible();
        await expect(search).toBeFocused();
        await expect(page.getByText(seeded.texts.scheduled)).toBeVisible();

        await search.fill("zzzz-no-match");
        await expect(page.getByRole("heading", { name: "No posts match" })).toBeVisible();
        await page.getByRole("button", { name: "Clear search and filters" }).press("Enter");
        await expect(search).toHaveValue("");
    });

    test("status tabs follow the tabs pattern: one tab stop, arrow keys move and select", async ({ signedIn: page }) => {
        await page.goto("/schedule");
        const tablist = page.getByRole("tablist", { name: "Post status" });
        const all = tablist.getByRole("tab", { name: /^All/ });
        await expect(all).toHaveAttribute("aria-selected", "true");
        await all.focus();
        await page.keyboard.press("ArrowRight");
        const drafts = tablist.getByRole("tab", { name: /^Drafts/ });
        await expect(drafts).toBeFocused();
        await expect(drafts).toHaveAttribute("aria-selected", "true");
        await expect(page).toHaveURL(/tab=drafts/);
        await expect(page.getByRole("tabpanel", { name: /^Drafts/ })).toBeVisible();
        await page.keyboard.press("End");
        await expect(tablist.getByRole("tab", { name: /^Needs attention/ })).toBeFocused();
        // Only the selected tab is in the tab sequence.
        await expect(tablist.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
    });

    test("a scheduled post can be unscheduled and rescheduled from its named menu, by keyboard", async ({ signedIn: page, seeded }) => {
        await page.goto("/schedule?tab=scheduled");
        const menu = page.getByRole("button", { name: /^Post actions for We moved our standups to async/ });
        await menu.focus();
        await page.keyboard.press("Enter");
        await page.getByRole("menuitem", { name: "Unschedule" }).focus();
        await page.keyboard.press("Enter");
        await expect(page.getByText(seeded.texts.scheduled)).toHaveCount(0); // it left the Scheduled tab

        await page.goto("/schedule?tab=drafts");
        const draftMenu = page.getByRole("button", { name: /^Post actions for We moved our standups to async/ });
        await draftMenu.focus();
        await page.keyboard.press("Enter");
        await page.getByRole("menuitem", { name: "Schedule" }).focus();
        await page.keyboard.press("Enter");

        const dialog = page.getByRole("dialog", { name: "Schedule Post" });
        await expect(dialog).toBeVisible();
        await expect(dialog.getByText(/Times are in/)).toBeVisible();
        // Pick tomorrow in the date grid with the keyboard.
        const grid = dialog.getByRole("grid");
        await grid.locator('button[tabindex="0"]').focus();
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("Enter");
        const hour = dialog.getByRole("combobox", { name: "Hour" });
        await hour.focus();
        await page.keyboard.press("Enter");
        await page.getByRole("option", { name: "14" }).press("Enter");
        await expect(dialog.getByText(/Publishes .* at 2:\d\d PM \(/)).toBeVisible();
        await dialog.getByRole("button", { name: "Schedule Post" }).press("Enter");
        await expect(dialog).toHaveCount(0);

        await page.goto("/schedule?tab=scheduled");
        await expect(page.getByText(seeded.texts.scheduled)).toBeVisible();
    });

    test("scheduling without a connected LinkedIn account explains what's needed", async ({ signedIn: page, seeded }) => {
        await setUserLinkedIn(seeded.user, null);
        try {
            await page.goto("/schedule?tab=drafts");
            const menu = page.getByRole("button", { name: /^Post actions for Draft: three things we changed/ });
            await menu.focus();
            await page.keyboard.press("Enter");
            await page.getByRole("menuitem", { name: "Schedule" }).press("Enter");
            const dialog = page.getByRole("dialog", { name: "Connect Social Account" });
            await expect(dialog.getByText("You need to connect a social account before scheduling a post.")).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(menu).toBeFocused();
        } finally {
            await setUserLinkedIn(seeded.user, seeded.user.displayName);
        }
    });
});

test.describe("Calendar", () => {
    test("deep link selects the day; the queue lists post, time and status; the grid has one tab stop", async ({ signedIn: page, seeded }) => {
        const when = await scheduledAt(seeded);
        await page.goto(`/calendar?date=${dayKey(when)}`);
        const day = when.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
        await expect(page.getByRole("heading", { level: 2, name: day })).toBeVisible();
        const queue = page.getByRole("list").filter({ hasText: seeded.texts.scheduled });
        await expect(queue.getByText(seeded.texts.scheduled)).toBeVisible();
        await expect(queue.getByText(when.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }))).toBeVisible();
        await expect(queue.getByText("Scheduled", { exact: true })).toBeVisible();

        const grid = page.getByRole("grid");
        await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1);
        const selectedDay = grid.getByRole("button", { name: new RegExp(`${day.split(",")[0]}.*selected.*1 scheduled post`) });
        await expect(selectedDay).toBeVisible();
    });

    test("arrow keys move through days, Enter picks one and the day queue follows", async ({ signedIn: page, seeded }) => {
        const when = await scheduledAt(seeded);
        await page.goto(`/calendar?date=${dayKey(when)}`);
        const grid = page.getByRole("grid");
        await grid.locator('button[tabindex="0"]').focus();
        await page.keyboard.press("ArrowRight");
        const next = new Date(when.getTime() + 86_400_000);
        await expect.poll(async () => (await focused(page)).text).toContain(next.toLocaleDateString("en-US", { weekday: "long" }));
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(new RegExp(`date=${dayKey(next)}`));
        await expect(page.getByText(/Nothing scheduled on/)).toBeVisible();
        // The empty day points to the next scheduled post.
        await expect(page.getByRole("button", { name: /^Go to / }).first()).toBeVisible();
    });

    test("Create post for a day carries the date into Content Studio", async ({ signedIn: page }) => {
        const future = new Date(Date.now() + 5 * 86_400_000);
        await page.goto(`/calendar?date=${dayKey(future)}`);
        const create = page.getByRole("link", { name: new RegExp(`Create post for ${future.toLocaleDateString("en-US", { month: "short" })} ${future.getDate()}`) }).first();
        await create.press("Enter");
        await expect(page).toHaveURL(new RegExp(`/create\\?date=${dayKey(future)}`));
        await expect(page.getByRole("region", { name: "Publish date and time" })).toBeVisible();
    });
});

test.describe("errors", () => {
    test("a failed request is shown next to the form and announced", async ({ signedIn: page }) => {
        await page.route("**/submitContactMessage", (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { status: "INTERNAL", message: "internal" } }) }));
        await page.goto("/settings/contact");
        await page.getByLabel("Message").fill("I can't find my scheduled post from yesterday.");
        await page.getByRole("button", { name: "Send message" }).press("Enter");
        await expect(page.locator("main").getByRole("alert")).toContainText("We couldn't send your message");
        // The text is kept so nothing is lost.
        await expect(page.getByLabel("Message")).toHaveValue("I can't find my scheduled post from yesterday.");
    });

    test("an invalid form moves focus to the first problem and explains it", async ({ signedIn: page }) => {
        await page.goto("/settings/contact");
        await page.getByLabel("Message").fill("short");
        await page.getByRole("button", { name: "Send message" }).press("Enter");
        const message = page.getByLabel("Message");
        await expect(message).toBeFocused();
        await expect(message).toHaveAttribute("aria-invalid", "true");
        await expect(page.getByText("Write at least 10 characters.")).toBeVisible();
    });
});
