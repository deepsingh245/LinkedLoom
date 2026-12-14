import { test, expect } from "./support/fixtures";
import { signIn } from "./support/auth";

async function logOut(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await page.getByRole("button", { name: "Log out", exact: true }).last().click();
  await expect(page).toHaveURL(/\/login/);
}

test("Starter Helper opens once, reminds on the third sign-in, and replays from Help", async ({ page, seeded }) => {
  await signIn(page, seeded.user);
  const guide = page.getByRole("dialog", { name: "Create post" });
  await expect(guide).toBeVisible();
  await expect(guide.getByText("Step 1 of")).toBeVisible();
  await guide.getByRole("button", { name: "Later" }).click();
  await page.reload();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await logOut(page);
  await signIn(page, seeded.user);
  await expect(page.getByText("Continue setup guide")).toHaveCount(0);
  await logOut(page);
  await signIn(page, seeded.user);
  await expect(page.getByText("Continue setup guide")).toBeVisible();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(guide).toBeVisible();
  await guide.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("dialog", { name: "Posts" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Next" }).click();
  const calendar = page.getByRole("dialog", { name: "Calendar" });
  if (await calendar.getByRole("button", { name: "Next" }).isVisible().catch(() => false)) {
    await calendar.getByRole("button", { name: "Next" }).click();
    await page.getByRole("dialog", { name: "Autopilot" }).getByRole("button", { name: "Done" }).click();
  } else {
    await calendar.getByRole("button", { name: "Done" }).click();
  }

  await page.getByRole("link", { name: "Help & contact" }).click();
  await page.getByRole("button", { name: "Start guide" }).click();
  await expect(guide).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("@narrow Starter Helper keeps controls visible and supports keyboard navigation", async ({ page, seeded }) => {
  await signIn(page, seeded.user);
  const guide = page.getByRole("dialog");
  await expect(guide).toBeVisible();
  await guide.getByRole("button", { name: "Next" }).focus();
  await page.keyboard.press("Enter");
  await expect(guide).toContainText("Posts");
  await guide.getByRole("button", { name: "Back" }).focus();
  await page.keyboard.press("Enter");
  await expect(guide).toContainText("Create post");
  await page.evaluate(() => {
    document.querySelectorAll("[data-starter-target=posts]").forEach((element) => element.removeAttribute("data-starter-target"));
  });
  await guide.getByRole("button", { name: "Next" }).click();
  await expect(guide).toContainText("Calendar");
  await guide.getByRole("button", { name: "Back" }).click();
  await expect(guide).toContainText("Create post");
  const bounds = await guide.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(412);
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(915);
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});
