import { defineConfig, devices } from "@playwright/test";

/**
 * Accessibility + keyboard + browser-agent tests (e2e/). They drive the app the way a person or an agent does:
 * role/label/text locators only. Runs against the local dev stack:
 *   - Next dev server on http://localhost:3000 (reused if already running), with NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true
 *   - Firebase emulators (auth 9099, firestore 8080, functions 5001, storage 9199): `cd functions && npm run emulators`
 * Each test seeds its own throwaway user (e2e/support/emulator.ts); the demo account is never touched.
 */
export default defineConfig({
    testDir: "./e2e",
    timeout: 90_000,
    expect: { timeout: 15_000 },
    fullyParallel: false,
    workers: 1,
    retries: 0,
    reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
    use: {
        baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
        trace: "retain-on-failure",
        screenshot: "only-on-failure",
        // The dev server compiles routes on first visit.
        navigationTimeout: 60_000,
        actionTimeout: 15_000,
    },
    projects: [
        { name: "chromium-light", use: { ...devices["Desktop Chrome"], colorScheme: "light" }, grepInvert: /@narrow|@audit/ },
        { name: "chromium-dark", use: { ...devices["Desktop Chrome"], colorScheme: "dark" }, grep: /@themes/ },
        { name: "narrow", use: { ...devices["Pixel 7"], browserName: "chromium" }, grep: /@narrow/ },
    ],
    webServer: {
        command: "npm run dev",
        url: "http://localhost:3000",
        reuseExistingServer: true,
        timeout: 180_000,
    },
});
