/**
 * Writes the public-safe knowledge bundle for Ask LinkedLoom to tmp/ask-kb/ (gitignored).
 * Upload that folder to a Cloud Storage bucket and import it into a Discovery Engine Data Store
 * (see docs/DEPLOYMENT.md, "Ask LinkedLoom knowledge base").
 *
 *   npm run export:ask-kb
 *
 * Only product-facing text goes in: the help-center answers, the app's pages and deep links, the "product truth"
 * section of docs/DESIGN.md, the starter-guide steps and the privacy policy. Nothing from .env files, functions
 * source, HANDOFF, DEPLOYMENT or AGENTS ever does, and the script refuses to finish if the output looks like it
 * holds a secret or an env file line.
 *
 * Runs on plain Node (type stripping): `node --experimental-strip-types scripts/export-ask-kb.ts`.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "tmp", "ask-kb");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");

/** Never read, whatever the sources say. */
const EXCLUDED = [/^docs\/(HANDOFF|DEPLOYMENT)\.md$/i, /(^|\/)AGENTS\.md$/i, /(^|\/)\.env/i, /^functions\/src\/(?!ask-linkedloom\/faq\.ts$)/];
function assertAllowed(path: string) {
    if (EXCLUDED.some((re) => re.test(path))) throw new Error(`Refusing to read an excluded source: ${path}`);
}
function source(path: string): string {
    assertAllowed(path);
    return read(path);
}

interface Doc {
    file: string;
    title: string;
    from: string[];
    body: string;
}
const docs: Doc[] = [];

// ---- 1. help-center answers (the same curated answers the assistant falls back to) -----------------------------
const faqPath = "functions/src/ask-linkedloom/faq.ts";
assertAllowed(faqPath);
const { FAQ_ENTRIES } = (await import(pathToFileURL(join(root, faqPath)).href)) as {
    FAQ_ENTRIES: Array<{ id: string; keywords: string[]; answer: string; links: Array<{ label: string; href: string }> }>;
};
docs.push({
    file: "help-center.md",
    title: "LinkedLoom help center",
    from: [faqPath],
    body: FAQ_ENTRIES.map((e) => `## ${e.id.replace(/_/g, " ")}\n\n${e.answer}\n\nRelated pages: ${e.links.map((l) => `${l.label} (${l.href})`).join(", ")}\n`).join("\n"),
});

// ---- 2. pages and deep links -------------------------------------------------------------------------------------
const routesSource = source("lib/routes.ts");
const routeLines = [...routesSource.matchAll(/^\s+([A-Z_]+):\s*"([^"]+)"/gm)]
    .filter(([, key]) => !["ADMIN_OPS", "SETTINGS", "HOME"].includes(key))
    .map(([, key, path]) => `- ${key.toLowerCase().split("_").map((w) => (w === "ai" ? "AI" : w[0].toUpperCase() + w.slice(1))).join(" ")}: ${path}`);
const design = source("docs/DESIGN.md");
const deepLinks = design.match(/\*\*Deep links\*\*[^\n]*/)?.[0] ?? "";
docs.push({
    file: "app-pages.md",
    title: "LinkedLoom pages and links",
    from: ["lib/routes.ts", "docs/DESIGN.md"],
    body: `Pages in the app (path after the site address):\n\n${routeLines.join("\n")}\n\n${deepLinks.replace(/\*\*/g, "")}\n`,
});

// ---- 3. product truth ----------------------------------------------------------------------------------------------
const truthStart = design.indexOf("**Product truth");
const truthEnd = design.indexOf("**Audience and goal");
if (truthStart < 0 || truthEnd < 0) throw new Error("docs/DESIGN.md: the product-truth section moved; update scripts/export-ask-kb.ts");
const starterNote = design.match(/\*\*Starter Helper:\*\*[^\n]*/)?.[0] ?? "";
docs.push({
    file: "product-truth.md",
    title: "What LinkedLoom does today",
    from: ["docs/DESIGN.md"],
    body: `${design
        .slice(truthStart, truthEnd)
        .replace(/\*\*/g, "")
        .replace(/\*([^*]+)\*/g, "$1")
        .replace("Product truth: never claim more than this.", "This is everything LinkedLoom claims to do today.")
        .replace("Never imply:", "Not claimed:")
        .trim()}\n\n${starterNote.replace(/\*\*/g, "")}\n`,
});

// ---- 4. starter guide ------------------------------------------------------------------------------------------------
const starter = source("components/features/starter-helper/StarterHelper.tsx");
const steps = [...starter.matchAll(/\{\s*target:\s*"[^"]+",\s*title:\s*"([^"]+)",\s*description:\s*"([^"]+)"/g)].map(([, title, description]) => `- ${title}: ${description}`);
docs.push({ file: "starter-guide.md", title: "Starter guide steps", from: ["components/features/starter-helper/StarterHelper.tsx"], body: `${steps.join("\n")}\n` });

// ---- 5. privacy policy (page text only) ---------------------------------------------------------------------------
function jsxToText(tsx: string): string {
    const body = tsx.slice(tsx.indexOf("<LegalPage"));
    return body
        .replace(/<h2>([\s\S]*?)<\/h2>/g, "\n\n## $1\n")
        .replace(/<\/(p|li|section)>/g, "\n")
        .replace(/<li[^>]*>/g, "\n- ")
        .replace(/<[^>]+>/g, "")
        .replace(/\{" "\}/g, " ")
        .replace(/\{[^{}]*\}/g, "")
        .replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
        .replace(/[ \t]+/g, " ")
        .replace(/\n[ \t]+/g, "\n")
        .replace(/- \n/g, "- ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}
docs.push({ file: "privacy-policy.md", title: "LinkedLoom privacy policy", from: ["app/(legal)/privacy/page.tsx"], body: `${jsxToText(source("app/(legal)/privacy/page.tsx"))}\n` });

// ---- guard: nothing secret-looking leaves -------------------------------------------------------------------------
const FORBIDDEN: Array<[string, RegExp]> = [
    ["env-style KEY=value line", /^[A-Z][A-Z0-9_]{3,}=\S/m],
    ["OpenAI-style key", /\bsk-[A-Za-z0-9_-]{16,}/],
    ["Google API key", /\bAIza[0-9A-Za-z_-]{25,}/],
    ["private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
    ["local path", /[A-Za-z]:\\Users\\|\/home\/[a-z]/],
    ["service-account file name", /service-account|serviceAccount/i],
];
for (const doc of docs) {
    if (doc.body.trim().length < 80) throw new Error(`${doc.file} came out nearly empty; a source probably changed shape.`);
    for (const [label, re] of FORBIDDEN) if (re.test(doc.body)) throw new Error(`${doc.file} contains a ${label}; refusing to write the bundle.`);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
for (const doc of docs) writeFileSync(join(outDir, doc.file), `# ${doc.title}\n\n${doc.body}`);
writeFileSync(join(root, "tmp", "ask-kb-manifest.json"), `${JSON.stringify(docs.map((d) => ({ file: d.file, title: d.title, from: d.from, characters: d.body.length })), null, 2)}\n`);

console.log(`Wrote ${docs.length} files to ${relative(root, outDir)}:`);
for (const name of readdirSync(outDir)) console.log(`  ${name}`);
console.log("Upload that folder to Cloud Storage and import it into the Data Store (docs/DEPLOYMENT.md).");
