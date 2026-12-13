// Cloud Functions lint (ESLint 9 flat config). Correctness rules only, no formatting/style rules.
// Having this file here also stops ESLint from picking up the web app's Next.js config one folder up.
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
    { ignores: ["lib/**", "node_modules/**", "coverage/**", "scripts/**", "eslint.config.mjs"] },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        files: ["src/**/*.ts", "test/**/*.ts"],
        languageOptions: { globals: { ...globals.node } },
        rules: {
            // Firebase/SDK payloads are loosely typed; flag `any` without failing the build.
            "@typescript-eslint/no-explicit-any": "warn",
            "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
            // Lazy-loaded heavy SDKs use require() inside functions on purpose (keeps cold starts and discovery fast).
            "@typescript-eslint/no-require-imports": "off",
        },
    },
);
