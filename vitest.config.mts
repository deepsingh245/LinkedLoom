import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for the web app's pure helpers (lib/**). Cloud Functions have their own suite in functions/.
export default defineConfig({
    resolve: {
        alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
    },
    test: {
        include: ["lib/**/*.test.ts"],
        // Run from the repo root only; functions/ has its own vitest setup.
        exclude: ["functions/**", "node_modules/**"],
        environment: "node",
    },
});
