import { test, expect } from "./support/fixtures";
import { signIn } from "./support/auth";

const dismissStarter = async (page: import("@playwright/test").Page) => {
  await page.getByRole("dialog").getByRole("button", { name: "Later" }).click();
};

test("Autopilot has a detailed tour on early visits and manual replay", async ({ page, seeded }) => {
  await signIn(page, seeded.user);
  await dismissStarter(page);
  const autopilotLink = page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Autopilot" });
  test.skip(!(await autopilotLink.count()), "Autopilot is disabled");
  await autopilotLink.click();
  const guide = page.getByRole("dialog");
  await expect(guide).toBeVisible();
  await expect(guide).toContainText("Autopilot");
  await guide.getByRole("button", { name: "Next" }).click();
  await guide.getByRole("button", { name: "Later" }).click();
  await page.reload();
  await expect(guide).toHaveCount(0);

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Overview" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await autopilotLink.click();
  await expect(guide).toBeVisible();
  await expect(guide).toContainText("Your next step");
  const titles: string[] = [];
  while (await guide.getByRole("button", { name: "Next" }).count()) {
    titles.push(await guide.getByRole("heading").innerText());
    await guide.getByRole("button", { name: "Next" }).click();
  }
  titles.push(await guide.getByRole("heading").innerText());
  expect(titles.length).toBeGreaterThanOrEqual(6);
  expect(titles).toEqual(expect.arrayContaining(["Personas", "Drafts inbox", "Company context", "Research runs", "Stop all", "Autopilot settings"]));
  await guide.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Start guide" }).click();
  await expect(guide).toBeVisible();
  await expect(guide).toContainText("Autopilot");
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
});

test("Autopilot stops automatic tours after three visits when left unfinished", async ({ page, seeded }) => {
  await signIn(page, seeded.user);
  await dismissStarter(page);
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  const autopilotLink = navigation.getByRole("link", { name: "Autopilot" });
  test.skip(!(await autopilotLink.count()), "Autopilot is disabled");
  for (let visit = 1; visit <= 3; visit++) {
    await autopilotLink.click();
    const guide = page.getByRole("dialog");
    await expect(guide).toBeVisible();
    await guide.getByRole("button", { name: "Later" }).click();
    await navigation.getByRole("link", { name: "Overview" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  }
  await autopilotLink.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Start guide" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("@narrow Autopilot tour fits and supports Back and Escape", async ({ page, seeded }) => {
  await signIn(page, seeded.user);
  await dismissStarter(page);
  const autopilotLink = page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Autopilot" });
  test.skip(!(await autopilotLink.count()), "Autopilot is disabled");
  await autopilotLink.focus();
  await page.keyboard.press("Enter");
  const guide = page.getByRole("dialog");
  await expect(guide).toBeVisible();
  await guide.getByRole("button", { name: "Next" }).focus();
  await page.keyboard.press("Enter");
  await expect(guide).toContainText("Your next step");
  await guide.getByRole("button", { name: "Back" }).focus();
  await page.keyboard.press("Enter");
  await expect(guide).toContainText("Autopilot");
  const bounds = await guide.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(412);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(915);
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});
