import { test as base, expect, type Page } from "@playwright/test";
import { emulatorsRunning, seedWorkspace, type SeededWorkspace } from "./emulator";
import { signIn } from "./auth";

// One throwaway workspace per spec file. Playwright reuses a worker across files, so a worker-scoped fixture would
// leak state between files (e.g. a draft approved in one file missing in the next); cache by file instead.
const seededByFile = new Map<string, Promise<SeededWorkspace>>();

/**
 * `seeded`: the spec file's throwaway workspace (created on first use in that file).
 * `signedIn`: a page already signed in as that workspace's user.
 */
export const test = base.extend<{ seeded: SeededWorkspace; signedIn: Page }>({
    seeded: async ({}, provide, testInfo) => {
        if (!(await emulatorsRunning())) {
            base.skip(true, "Firebase emulators are not running (cd functions && npm run emulators)");
        }
        let workspace = seededByFile.get(testInfo.file);
        if (!workspace) {
            workspace = seedWorkspace();
            seededByFile.set(testInfo.file, workspace);
        }
        await provide(await workspace);
    },
    signedIn: async ({ page, seeded }, provide) => {
        // Existing journey specs exercise the app after onboarding; the Starter Helper has its own spec.
        await page.addInitScript((uid) => {
            localStorage.setItem(`linkedloom:starter:v1:${uid}`, JSON.stringify({ signIns: 1, lastSignInId: null, status: "done", step: 2, reminderShown: false }));
            localStorage.setItem(`linkedloom:autopilot-guide:v1:${uid}`, JSON.stringify({ visits: 1, entryId: "fixture", shownEntryId: "fixture", status: "done", step: 7 }));
        }, seeded.user.uid);
        await signIn(page, seeded.user);
        await provide(page);
    },
});

export { expect };

/** The element that currently has keyboard focus, described the way a screen reader would (role + name). */
export async function focused(page: Page) {
    return page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return { tag: "body", text: "", id: "" };
        return { tag: el.tagName.toLowerCase(), text: (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " "), id: el.id };
    });
}

/** Press Tab until focus lands on an element matching `predicate` (or give up after `max` presses). */
export async function tabTo(page: Page, predicate: (f: Awaited<ReturnType<typeof focused>>) => boolean, max = 60) {
    for (let i = 0; i < max; i++) {
        await page.keyboard.press("Tab");
        const f = await focused(page);
        if (predicate(f)) return f;
    }
    throw new Error("Never reached the expected element with Tab");
}
