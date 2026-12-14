// Publish-readiness check for the env files. Run before deploying:   cd functions && npm run check:env
//
// Reads functions/.env.linkedloom (the real backend file that `firebase deploy` uploads) and the repo-root
// .env.local (where the production frontend values are copied from). It prints KEY NAMES and OK / MISSING only,
// never a value, and exits with 1 when something blocks a safe deploy.
//
// Options (used by tests): --file <backend env file>  --frontend <frontend env file>

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : undefined; };
const backendFile = arg("--file") ?? path.resolve(here, "..", ".env.linkedloom");
const frontendFile = arg("--frontend") ?? path.resolve(here, "..", "..", ".env.local");

const repoRoot = path.resolve(here, "..", "..");
const label = (file) => { const rel = path.relative(repoRoot, file); return rel.startsWith("..") ? path.basename(file) : rel; };
const LOCAL_LOOKING = /localhost|127\.0\.0\.1|ngrok/i;
const problems = [];
const warnings = [];
const ok = [];
const block = (msg) => problems.push(msg);
const warn = (msg) => warnings.push(msg);

function read(file) {
  if (!fs.existsSync(file)) return null;
  const entries = [];
  const bad = [];
  fs.readFileSync(file, "utf8").split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const m = raw.match(/^\s*(?:export\s+)?([^=\s]+)\s*=\s*(.*)$/);
    if (!m) { bad.push(i + 1); return; }
    let value = m[2].trim();
    const quoted = (value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"));
    if (quoted) value = value.slice(1, -1);
    entries.push({ key: m[1], value, quoted, line: i + 1 });
  });
  const map = new Map();
  const dups = new Set();
  for (const e of entries) { if (map.has(e.key)) dups.add(e.key); map.set(e.key, e); }
  return { entries, map, dups: [...dups], bad };
}
const val = (env, k) => env.map.get(k)?.value ?? "";

// ------------------------------------------------------------------ backend
console.log(`\nBACKEND  ${label(backendFile)}  (uploaded by firebase deploy)`);
const be = read(backendFile);
if (!be) {
  block(`backend: ${path.basename(backendFile)} does not exist (copy functions/.env.example to it).`);
} else {
  if (be.bad.length) block(`backend: ${be.bad.length} line(s) are not KEY=VALUE or comments (line numbers: ${be.bad.join(", ")}).`);
  if (be.dups.length) block(`backend: duplicate keys: ${be.dups.join(", ")}.`);

  const REQUIRED = ["PROJECT_ID", "GEMINI_API_KEY", "LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET", "LINKEDIN_REDIRECT_URI"];
  for (const k of REQUIRED) {
    if (!val(be, k)) block(`backend: ${k} is empty.`);
    else ok.push(`backend: ${k} is set`);
  }

  const redirect = val(be, "LINKEDIN_REDIRECT_URI");
  if (redirect) {
    if (!/^https:\/\//i.test(redirect)) block("backend: LINKEDIN_REDIRECT_URI must start with https:// in production.");
    else if (LOCAL_LOOKING.test(redirect)) block("backend: LINKEDIN_REDIRECT_URI points at a local/dev address; use your production domain (the localhost value belongs in functions/.env.local).");
    else if (!/\/(integrations\/)?linkedin\/callback\/?$/i.test(redirect)) warn("backend: LINKEDIN_REDIRECT_URI does not end in /linkedin/callback or /integrations/linkedin/callback (the two pages that handle the callback).");
    else ok.push("backend: LINKEDIN_REDIRECT_URI is an https production callback (remember to list the same URL in the LinkedIn app)");
  }

  const inbox = val(be, "CONTACT_INBOX_EMAIL");
  if (!inbox) warn("backend: CONTACT_INBOX_EMAIL is empty: contact messages are stored but not emailed, and ops alerts are only logged.");
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inbox)) block("backend: CONTACT_INBOX_EMAIL is not a valid email address.");
  else ok.push("backend: CONTACT_INBOX_EMAIL is set");
  if (!val(be, "OPS_ALERT_EMAIL") && !inbox) warn("backend: neither OPS_ALERT_EMAIL nor CONTACT_INBOX_EMAIL is set, so ops alerts are only written to the logs.");
  if (!val(be, "CONTACT_HASH_SALT")) warn("backend: CONTACT_HASH_SALT is empty (the project id is used as the salt; any long random string is better).");
  const from = be.map.get("MAIL_FROM");
  if (from && /\s/.test(from.value) && !from.quoted) warn('backend: MAIL_FROM contains spaces; wrap the value in double quotes, e.g. MAIL_FROM="LinkedLoom <you@domain.com>".');

  // Things that must never reach production.
  const TEST_ONLY = ["AI_PROVIDER_MOCK", "RESEARCH_ALLOW_LOCALHOST", "LINKEDIN_API_BASE", "LINKEDIN_OAUTH_BASE", "MAIL_TRANSPORT", "FUNCTIONS_EMULATOR"];
  const present = TEST_ONLY.filter((k) => be.map.has(k));
  if (present.length) block(`backend: test/emulator-only keys must not be in the deployed file: ${present.join(", ")}.`);
  const localValues = be.entries.filter((e) => e.key !== "LINKEDIN_REDIRECT_URI" && LOCAL_LOOKING.test(e.value)).map((e) => e.key);
  if (localValues.length) block(`backend: these keys point at local/dev addresses: ${localValues.join(", ")}.`);
  if (be.map.has("SMTP_URI")) block("backend: SMTP_URI is a Secret Manager secret (firebase functions:secrets:set SMTP_URI); remove it from the env file or the deploy fails on the name clash.");
  const reserved = be.entries.map((e) => e.key).filter((k) => /^(FIREBASE_|X_GOOGLE_|EXT_)/.test(k) || ["GCLOUD_PROJECT", "GOOGLE_CLOUD_PROJECT", "GCP_PROJECT", "PORT", "K_SERVICE", "K_REVISION", "K_CONFIGURATION", "FUNCTION_TARGET", "FUNCTION_SIGNATURE_TYPE"].includes(k));
  if (reserved.length) block(`backend: reserved names Firebase refuses to deploy: ${reserved.join(", ")}.`);
  const badNames = be.entries.map((e) => e.key).filter((k) => !/^[A-Z_][A-Z0-9_]*$/.test(k));
  if (badNames.length) block(`backend: key names must be UPPER_SNAKE_CASE: ${badNames.join(", ")}.`);
  const placeholders = ["GEMINI_API_KEY", "LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"].filter((k) => /^(your[-_ ]|xxx|changeme|todo|placeholder)/i.test(val(be, k)));
  if (placeholders.length) block(`backend: these still look like placeholders: ${placeholders.join(", ")}.`);
}

// ------------------------------------------------------------------ frontend
console.log(`FRONTEND ${label(frontendFile)}  (source of the values you paste into the host's dashboard)`);
const fe = read(frontendFile);
if (!fe) {
  warn(`frontend: ${path.basename(frontendFile)} does not exist; you will type the production variables into the host by hand.`);
} else {
  const FIREBASE = ["NEXT_PUBLIC_FIREBASE_API_KEY", "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN", "NEXT_PUBLIC_FIREBASE_PROJECT_ID", "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET", "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID", "NEXT_PUBLIC_FIREBASE_APP_ID"];
  for (const k of FIREBASE) { if (!val(fe, k)) block(`frontend: ${k} is empty.`); else ok.push(`frontend: ${k} is set`); }
  if (!val(fe, "NEXT_PUBLIC_CONTACT_EMAIL")) block("frontend: NEXT_PUBLIC_CONTACT_EMAIL is empty: the privacy and terms pages would show a placeholder address.");
  else ok.push("frontend: NEXT_PUBLIC_CONTACT_EMAIL is set");
  if (!val(fe, "NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID")) warn("frontend: NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID is empty (optional, only for Google Analytics).");
  const fp = val(fe, "NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  const bp = be ? val(be, "PROJECT_ID") : "";
  if (fp && bp && fp !== bp) block("frontend/backend: NEXT_PUBLIC_FIREBASE_PROJECT_ID and the backend PROJECT_ID are different projects.");
  const fbKeyShape = val(fe, "NEXT_PUBLIC_FIREBASE_API_KEY");
  if (fbKeyShape && /^(your[-_ ]|xxx|changeme)/i.test(fbKeyShape)) block("frontend: NEXT_PUBLIC_FIREBASE_API_KEY still looks like a placeholder.");
  if (val(fe, "NEXT_PUBLIC_USE_FIREBASE_EMULATORS") === "true") warn("frontend: .env.local is in emulator mode (fine on your machine). Do NOT set NEXT_PUBLIC_USE_FIREBASE_EMULATORS on the host.");
}

// ------------------------------------------------------------------ report
const line = (icon, msg) => console.log(`  ${icon} ${msg}`);
console.log("");
ok.forEach((m) => line("OK     ", m));
warnings.forEach((m) => line("WARN   ", m));
problems.forEach((m) => line("BLOCKER", m));

console.log(`
Set on the HOST for production (values are read at build time, so redeploy after changing them):
  NEXT_PUBLIC_FIREBASE_API_KEY, _AUTH_DOMAIN, _PROJECT_ID, _STORAGE_BUCKET, _MESSAGING_SENDER_ID, _APP_ID, _MEASUREMENT_ID (optional)
                                  copy from your .env.local
  NEXT_PUBLIC_API_URL             https://us-central1-${(be && val(be, "PROJECT_ID")) || "<project>"}.cloudfunctions.net
  NEXT_PUBLIC_AUTOPILOT_ENABLED   true to show Autopilot, false to hide it
  NEXT_PUBLIC_CONTACT_EMAIL       your support address
  Do NOT set: NEXT_PUBLIC_USE_FIREBASE_EMULATORS, NEXT_PUBLIC_HIDE_DEV_TOOLS

Not checkable from files (do these before deploying):
  - firebase functions:secrets:set SMTP_URI        (the contact form and ops alerts email through it)
  - Cloud Tasks + Secret Manager APIs enabled and the IAM roles granted   (docs/DEPLOYMENT.md section 7)
  - Production domain in Firebase Auth > Authorized domains, and the same callback URL listed in the LinkedIn app
`);

if (problems.length) {
  console.log(`NOT READY: ${problems.length} blocker(s), ${warnings.length} warning(s). Fix the blockers and run again.\n`);
  process.exit(1);
}
console.log(`READY for the env part of a deploy (${warnings.length} warning(s)).\n`);
