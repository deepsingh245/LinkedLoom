import { expect, type Page } from "@playwright/test";
import type { TestUser } from "./emulator";

/** Sign in through the real login form, using only labels and button names (keyboard: Tab between fields, Enter submits). */
export async function signIn(page: Page, user: TestUser) {
    await page.goto("/login");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    await page.getByLabel("Password", { exact: true }).press("Enter");
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { level: 1 }).or(page.getByRole("dialog", { name: "Create post" }))).toBeVisible();
}
