# LinkedLoom – Deployment & Ops Cheat Sheet

Private project. This is the "I forgot how to do X" doc.

- Firebase project: `linkedloom` (alias `default` in `functions/.firebaserc`)
- **Production branch: `prod-v2`** (see §1)
- All `firebase` commands run from the **`functions/`** folder (that's where `firebase.json` lives, there is none in the repo root).

---

## 1. Branches

| Branch | Purpose |
|---|---|
| `prod-v2` | **Production.** Only deploy from here. |
| `feature/*` | Feature work, merged into `prod-v2` when tested. |
| `dev` | Not used for releases; everything on it is already in `prod-v2`. |
| `main` | Not used for deploys. Stale since 2026-08-06 (it only holds the tanstack merge and its revert); don't merge feature branches into it. |

Flow: `feature/x` → `prod-v2` → deploy. Never deploy functions/rules from a feature branch.

(A separate `prod-v3` branch was planned on 2026-10-12 but never created; `prod-v2` stays the production branch.)

---

## 2. One-time setup on a new machine

```bash
npm install -g firebase-tools
firebase login
cd functions && npm install && cd ..
npm install
```

Check the project: `cd functions && firebase use` (should say `linkedloom`).

### Per-project CLI profile (recommended when you use several Google accounts or Firebase projects)

`gcloud` and the Firebase CLI keep **one global login and one default project**, so a command can run against the wrong account or project (a `403 Caller does not have required permission`, or `gcloud` defaulting to another product's project). A profile gives one terminal its own logins and default project, and changes nothing global:

```powershell
. .\scripts\use-project.ps1        # leading dot and space; the prompt now shows [linkedloom]
gcloud auth login                    # first time in this profile only: sign in with the account that owns linkedloom
gcloud auth application-default login
firebase login
```

Logins are stored in `~\.cli-profiles\linkedloom\` (outside the repo, so tokens can't be committed). Run it in every terminal where you deploy or use `gcloud`; a second project gets its own terminal and profile: `. .\scripts\use-project.ps1 -Name other -Project other-project-id`. Leave a profile with `Exit-ProjectProfile` or by closing the terminal.

Lighter built-in options: `firebase deploy --project linkedloom --account you@example.com`, `firebase login:add` plus `firebase login:use <email>` inside a project folder, and `gcloud config configurations create linkedloom` with `CLOUDSDK_ACTIVE_CONFIG_NAME=linkedloom` per shell.

---

## 3. Environment variables

Templates with every key, its default and which values are secrets: `.env.example` (frontend) and `functions/.env.example`.

**Env files: three kinds**

| Kind | Frontend (repo root) | Backend (`functions/`) | In git? |
|---|---|---|---|
| Example | `.env.example` | `functions/.env.example` | yes |
| Test | none needed | `functions/.env.demo-linkedloom-test` (used by `npm run test:e2e`: mock AI, fake LinkedIn, low caps) | yes, no secrets |
| Real | `.env.local` on your machine; **production values are set in the host's dashboard, not in a file** | `functions/.env.linkedloom` (uploaded by `firebase deploy`, and also read by the local emulators) | no |

One small extra file: `functions/.env.local` holds only what must differ while running locally (the localhost LinkedIn redirect, a short retry backoff). The emulators read it; it is never deployed. There is no `.env`, `.env.production` or `functions/.env` any more. `.gitignore` ignores every `.env*` file except the examples and the test file, so a real file can't be committed by accident.

### Frontend – `.env.local` in the repo root (never commit)

It has two modes, kept side by side in the file: **A** local emulators (`NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true`, `NEXT_PUBLIC_API_URL=http://127.0.0.1:5001/linkedloom/us-central1`) and **B** the real project (`…EMULATORS=false`, `NEXT_PUBLIC_API_URL=https://us-central1-linkedloom.cloudfunctions.net`). Use one, restart `npm run dev`.

```bash
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=
NEXT_PUBLIC_API_URL=https://us-central1-linkedloom.cloudfunctions.net   # local emulator: http://127.0.0.1:5001/linkedloom/us-central1
NEXT_PUBLIC_CONTACT_EMAIL=you@yourdomain.com                            # shown on /privacy and /terms
NEXT_PUBLIC_AUTOPILOT_ENABLED=false                                      # "true" shows the AI Autopilot nav + /autopilot pages (keep false in prod until launch)
```

Where the frontend env goes in prod: set the same variables in your host's dashboard (Vercel etc.), then redeploy – `NEXT_PUBLIC_*` values are baked in at build time.

**Publish day: env checklist**

1. Fill every empty key in `functions/.env.linkedloom` (AI key, LinkedIn client id and secret, the **production** `LINKEDIN_REDIRECT_URI`, contact and ops emails) and `NEXT_PUBLIC_CONTACT_EMAIL` in `.env.local`.
2. Run the check. It prints key names and OK / WARN / BLOCKER only, never a value, and exits with an error while anything blocks a safe deploy (empty required keys, a localhost or non-https redirect, test-only keys such as `AI_PROVIDER_MOCK`, duplicates, placeholders, `SMTP_URI` in the file):
   ```powershell
   cd functions
   npm run check:env
   ```
3. Create the email secret (not an env-file value): `firebase functions:secrets:set SMTP_URI`.
4. Set these on the **host** (Production scope) and redeploy:

   | Variable | Production value |
   |---|---|
   | `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`, `_MESSAGING_SENDER_ID`, `_APP_ID`, `_MEASUREMENT_ID` (optional) | the same values as in your `.env.local` |
   | `NEXT_PUBLIC_API_URL` | `https://us-central1-linkedloom.cloudfunctions.net` |
   | `NEXT_PUBLIC_AUTOPILOT_ENABLED` | `true` to show Autopilot, `false` to hide it |
   | `NEXT_PUBLIC_CONTACT_EMAIL` | your support address |

   Do **not** set `NEXT_PUBLIC_USE_FIREBASE_EMULATORS` or `NEXT_PUBLIC_HIDE_DEV_TOOLS` on the host. To print the Firebase lines to copy (in your own terminal): `Get-Content .env.local | Select-String '^NEXT_PUBLIC_(FIREBASE_|AUTOPILOT|CONTACT)'`.
5. After the first deploy, list the production domain in Firebase Auth → Authorized domains and the same `LINKEDIN_REDIRECT_URI` in the LinkedIn app.

### Backend – `functions/.env.linkedloom` (never commit)

```bash
GEMINI_API_KEY=
PROJECT_ID=linkedloom

LINKEDIN_CLIENT_ID=
LINKEDIN_CLIENT_SECRET=
LINKEDIN_REDIRECT_URI=https://<prod-domain>/integrations/linkedin/callback

REDDIT_CLIENT_ID=
REDDIT_CLIENT_SECRET=
REDDIT_REDIRECT_URI=https://<prod-domain>/integrations/reddit/callback
REDDIT_USER_AGENT=web:linkedloom:1.0 (by /u/<your_reddit_username>)
REDDIT_MAX_POSTS_PER_DAY=5

# AI (Autopilot Phase 2) – managed keys LinkedLoom pays for
OPENAI_API_KEY=                 # only needed if managed calls use OpenAI (default managed provider is Gemini)
AUTOPILOT_TRIAL_CREDITS=200     # credits every new workspace starts with
FREE_MONTHLY_CREDITS=200        # free credits every workspace is topped up to on the 1st of each month (UTC)
# BYOK_OPENAI_ENABLED=true      # OpenAI keys are "coming soon" and off; set true only once Ask and web search work with them
EDITOR_TEXT_DAILY_CAP=100       # Create Post text generations per user per day (metered, not charged)
EDITOR_IMAGE_DAILY_CAP=30       # Create Post images per user per day
BYOK_DAILY_CALL_CAP=200         # AI calls per workspace per day on users' own keys
AUTOPILOT_DAILY_RUNS=10         # research runs per workspace per day
AUTOPILOT_RUN_MAX_AI_CALLS=12    # hard cap of AI calls inside one research run
# Scheduled + durable runs (Phase 4)
AUTOPILOT_MAX_PENDING_DRAFTS=6              # scheduled research pauses while this many drafts wait for review
AUTOPILOT_MIN_CREDITS_TO_RUN=20             # scheduled runs are skipped below this many available credits (managed billing only)
AUTOPILOT_RESEARCH_LEAD_MINUTES=90          # research starts this long before each posting window
AUTOPILOT_MAX_SCHEDULE_LATENESS_MINUTES=240 # a scheduled run overdue by more than this is skipped (window passed)
AUTOPILOT_STUCK_AFTER_MINUTES=20            # a run with no progress this long is re-queued/failed by the reaper
RESEARCH_RETRY_MIN_BACKOFF=15               # seconds before Cloud Tasks retries a failed step (Firebase param; 1 in the test env)
AUTOPILOT_AUTO_PUBLISH_MIN_QUALITY=70       # opt-in auto-publish only schedules drafts at or above this quality score
PUBLISH_MAX_ATTEMPTS=3                      # automatic attempts for temporary publish errors before FAILED
PUBLISH_LEASE_MS=300000                     # a post stuck in PUBLISHING longer than this goes to RECONCILIATION_REQUIRED
PUBLISH_MAX_LATE_MS=10800000                # a scheduled post more than 3 h late is NOT auto-published: status MISSED, the user decides
# Abuse limits (functions/src/global-options.ts, shared/rate-limit.ts)
FUNCTIONS_MAX_INSTANCES=10                  # default instance cap per function (scheduled jobs always 1)
RATE_LIMIT_WRITES_PER_MIN=60                # per user, non-AI callables; 0 turns a limit off
RATE_LIMIT_ACTIONS_PER_MIN=30               # approve/unschedule, start/cancel/retry runs
RATE_LIMIT_PUBLISH_PER_MIN=10               # publish now / republish / LinkedIn publish endpoint
RATE_LIMIT_READS_PER_MIN=120                # previews, status lookups, LinkedIn analytics
# Ops alerts (functions/src/ops/alerts.ts, hourly) – emailed through the contact mailer (needs SMTP_URI)
OPS_ALERT_EMAIL=                            # falls back to CONTACT_INBOX_EMAIL; neither set = only logged
OPS_ALERT_FAILED_RUNS=5                     # failed research runs in 24 h
OPS_ALERT_DAILY_SPEND_USD=20                # AI spend in 24 h
OPS_ALERT_PUBLISH_PROBLEMS=3                # posts FAILED / MISSED / needing a check in 24 h
OPS_ALERT_HEARTBEAT_MINUTES=45              # publisher silent this long
OPS_ALERT_STUCK_RESERVATIONS=10             # credit holds past expiry
OPS_ALERT_REPEAT_HOURS=6                    # the same alert is sent at most this often
# LINKEDIN_API_BASE=http://127.0.0.1:9xxx   # TESTS ONLY: honoured only inside the emulator
# LINKEDIN_OAUTH_BASE=http://127.0.0.1:9xxx # TESTS ONLY (token endpoint), emulator only
```

Users' own keys (BYOK) are **not** in `.env`: they go to Google Cloud Secret Manager at runtime (see §7.1). Managed keys still come from `.env`; moving them to `firebase functions:secrets:set` is a later hardening step (remove them from `.env` at the same time, or deploy fails on the name clash).

`firebase deploy --only functions` uploads `functions/.env.linkedloom` with the code (Firebase loads `.env` and then `.env.<projectId>`; only the project-named file exists now). The local emulators read the same file and then `functions/.env.local`, which overrides it. That is why the production `LINKEDIN_REDIRECT_URI` value can sit in the real file while local runs keep the localhost value.

Redirect URIs must match **exactly** what is registered in the LinkedIn app and the Reddit app (Reddit is on hold; see [`HANDOFF.md` §7](HANDOFF.md#7-reddit-on-hold)).

---

## 4. Firestore rules

File: `functions/firestore.rules`. Summary of what they enforce:
- `users/{uid}`: only that user. `users/{uid}/connections/*` and `redditPosts/*` (OAuth tokens): **nobody from the client**, backend only.
- `posts/{id}`: only the owner (`user_id == auth.uid`).
- Everything else (`oauthStates`, `analytics`): backend only.

Deploy:
```bash
cd functions
firebase deploy --only firestore:rules
```

Test before deploying (emulator): `firebase emulators:start --only firestore,auth` and run the app against it. Rollback: Firebase Console → Firestore → Rules → history → pick the old version → Publish.

> Admin SDK (Cloud Functions) ignores rules, so scheduler/publish/OAuth still work.

## 5. Firestore indexes

File: `functions/firestore.indexes.json`. The scheduler query needs `(status, scheduledFor)`; the schedule page needs `(user_id, scheduledFor)`.

```bash
firebase deploy --only firestore:indexes
```
Building takes a few minutes; if you see `FAILED_PRECONDITION: The query requires an index` in the logs, click the link in the error and then copy the generated index into the JSON file so it's tracked.

## 6. Storage rules

File: `functions/storage.rules` (wired in `functions/firebase.json` → `"storage"`). Before 2026-10-12 this file did not exist, so the bucket was running on whatever default rules were set in the console.

What it allows:
- `users/{uid}/attachments/*` and `users/{uid}/profile/*`: owner can read/write/delete; uploads must be `image/*` and < 10 MB.
- `resized/users/{uid}/**`: owner read; no client writes (the `generateResizedImages` function writes them).
- everything else denied.

Deploy:
```bash
firebase deploy --only storage
```
First time on a project, Storage must be enabled in the console (Build → Storage → Get started) and the bucket name must equal `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`.

Note: images are shared to LinkedIn/Reddit through the **download URL** (it contains a token and works regardless of rules), so tightening read rules doesn't break publishing.

## 7. Cloud Functions

Deploy everything:
```bash
cd functions
npm run build          # must pass (tsc)
firebase deploy --only functions
```
Deploy specific ones (faster, safer):
```bash
firebase deploy --only functions:exchangeRedditToken,functions:publishToReddit
```
Whole "release" in one go:
```bash
firebase deploy --only functions,firestore:rules,firestore:indexes,storage
```

Functions in this repo: `generatePost`, `generateImage`, `enhanceImagePrompt` (ai.ts) · LinkedIn: `getLinkedInAuthUrl`, `exchangeLinkedInToken`, `publishToLinkedIn`, `getLinkedInAnalytics` · Reddit: `getRedditAuthUrl`, `exchangeRedditToken`, `publishToReddit`, `disconnectReddit`, `getRedditAnalytics` · `checkScheduledPosts` (every 10 min; claims each due post, publishes once per platform, retries only safe errors) · publishing callables `publishNow`, `resolvePublishCheck`, `republishPost` · `generateResizedImages` (Storage trigger).

AI Autopilot: personas `createPersona`, `updatePersona`, `setPersonaStatus`, `deletePersona`, `setAutopilotEnabled` · AI `addAIConnection`, `testAIConnection`, `revokeAIConnection`, `testPersonaGeneration` · credits `adminGrantCredits`, `sweepCreditReservations` (every 15 min) · research `runResearch` (queues a run and returns its id), `retryRun`, `cancelRun`, `updateContentItem`, `setContentStatus`, `exportContentToDraft`, company context `addContextDoc`, `updateContextDoc`, `deleteContextDoc`, approval `previewApproval`, `approveContent`, `unscheduleContent`, `setPersonaApprovalMode` (opt-in auto-publish), task worker `researchStep` (Cloud Tasks, one step per task), schedulers `dispatchResearch` (every 10 min), `reapResearchRuns` (every 15 min), `reconcileResearchSchedule` (daily), admin hooks `adminDispatchResearch` and `adminReapResearchRuns` (need the `admin: true` claim).

Account and ops: `getLinkedInConnectionStatus` (expiry for the in-app "reconnect LinkedIn" notice; never returns the token), `getOpsSummary` (admin claim only; powers `/admin/ops`), `opsAlerts` (hourly; emails when thresholds are crossed).

Limits: every function is capped at `FUNCTIONS_MAX_INSTANCES` (10) instances and scheduled jobs at 1 (`functions/src/global-options.ts`). Non-AI callables have per-user burst limits (`RATE_LIMIT_*`, state in server-only `rateLimits/*`); AI callables keep their daily caps.

Requirements: project on the **Blaze** plan; Node 22; Cloud Scheduler + Pub/Sub APIs are enabled automatically on first deploy of `checkScheduledPosts`.

### 7.2 One-time setup for scheduled/durable research (Phase 4)

1. Enable **Cloud Tasks**: `gcloud services enable cloudtasks.googleapis.com --project linkedloom`. The first deploy of `researchStep` creates its queue automatically.
2. The functions runtime service account must be allowed to queue tasks: grant it `roles/cloudtasks.enqueuer` and `roles/iam.serviceAccountUser` on itself (without these `runResearch` fails with a permission error).
3. Firestore **TTL policies** (Console → Firestore → Time-to-live): collection group `artifacts`, field `expireAt` (temporary fetched article text; the app also deletes it when a run ends), and `researchItems.expireAt`.
4. Indexes: `firebase deploy --only firestore:indexes` adds collection-group overrides for `personas.research.autoRun`, `workflowRuns.status` (reconcile job, reaper) and `workflowRuns.createdAt` / `usageRecords.createdAt` (ops summary and alerts). They take a few minutes to build.
5. Automatic research is **opt-in per persona** and runs only for `active` personas with a feed or web search; the kill switch ("Stop all") stops everything. Check logs with `firebase functions:log --only dispatchResearch,researchStep`.
6. Ops: with the admin claim you can call `adminDispatchResearch` (`{ reconcile: true }` rebuilds the schedule index) and `adminReapResearchRuns` by hand.
7. Scheduler health: `checkScheduledPosts` writes `system/publisher.lastRunAt` after every successful run; the app warns users with overdue posts when it is older than 30 min. If those warnings appear in production, check Cloud Scheduler for the `checkScheduledPosts` job and `firebase functions:log --only checkScheduledPosts`. (The Firestore emulator does not run scheduled functions by itself, so locally the warning is expected.)
8. A5 publishing: deploy `firestore:rules` (clients can no longer set publish statuses/fields) and `firestore:indexes` (`posts (status, nextAttemptAt)` for retries) **before** the functions. Auto-publish is opt-in per persona (confirmation dialog) and off by default.
9. Privacy: `/privacy` and `/terms` explain opt-in automatic research, approval/auto-publish, the Stop all switch, and temporary fetched article text (deleted when a run ends; unfinished-run artifacts marked to expire after 24 hours).

### 7.1 One-time setup for AI Autopilot (BYOK keys in Secret Manager)

1. Enable the API: `gcloud services enable secretmanager.googleapis.com --project linkedloom`.
2. Find the runtime service account of the functions (Console → Cloud Run → a function → Security; for 2nd-gen functions it's usually `PROJECT_NUMBER-compute@developer.gserviceaccount.com`).
3. Let it manage only BYOK secrets (names start with `byok-`):
   ```bash
   gcloud projects add-iam-policy-binding linkedloom \
     --member="serviceAccount:<RUNTIME_SA>" --role="roles/secretmanager.admin" \
     --condition='expression=resource.name.startsWith("projects/<PROJECT_NUMBER>/secrets/byok-"),title=byok-secrets-only'
   ```
   (`secrets.create` is checked on the project, so if creation is denied with the condition, use a custom role with `secretmanager.secrets.create` on the project plus the conditional binding for access/delete.)
4. Cost: Secret Manager bills per active secret version and per access; resolved keys are cached in memory for 5 minutes per instance.
5. Index: deploy `firestore:indexes` – the sweeper needs the `creditReservations (status, expiresAt)` collection-group index.
6. Admin grants: give your own account the admin claim once with the Admin SDK (`getAuth().setCustomUserClaims(uid, { admin: true })`), then call `adminGrantCredits`.
7. Research (Phase 3): set a Firestore **TTL policy** on collection group `researchItems`, field `expireAt` (Console → Firestore → Time-to-live) so dedupe memory is deleted after 30 days. Without it nothing breaks, the collection just grows.
8. ⚠️ Web search uses Gemini Google Search grounding, billed per query (`GROUNDING_COST_MICRO_USD_PER_QUERY` in `pricing.ts` is a placeholder) and its availability/pricing must be verified for the project. Research fetches third-party pages from Cloud Functions: `safe-fetch.ts` blocks private/metadata addresses; never loosen it, and `RESEARCH_ALLOW_LOCALHOST` must never be set outside the emulator test project.
9. ⚠️ Prices in `functions/src/ai-core/pricing.ts` and model ids in `registry.ts` are placeholders – verify against the official Gemini/OpenAI pages and bump `PRICE_VERSION` before charging anyone.

### 7.3 Contact form email (SMTP)

The contact form works without any setup: every message is saved in the `contactMessages` collection (Firebase console → Firestore). These steps make each message **also arrive in your inbox**. Replying to that email answers the person who wrote in. The same mail queue sends the ops alert emails (`OPS_ALERT_EMAIL`).

1. **Get SMTP login details.** Gmail example: turn on 2-step verification, then create an [app password](https://myaccount.google.com/apppasswords). Build the connection string, writing the `@` in your address as `%40`:

   ```text
   smtps://you%40gmail.com:YOUR_APP_PASSWORD@smtp.gmail.com:465
   ```

   Zoho, your host's SMTP or SendGrid SMTP work the same way (`smtps://user:password@host:465`).

2. **Store it as a secret** (kept in Google Secret Manager, never in code or `.env`):

   ```bash
   cd functions
   firebase functions:secrets:set SMTP_URI    # paste the string when asked
   ```

3. **Set the addresses.** In `functions/.env.linkedloom`: `CONTACT_INBOX_EMAIL=you@yourdomain.com` (where messages go) and, optionally, `MAIL_FROM="LinkedLoom <you@gmail.com>"` (with Gmail this must be your own address; without it the SMTP login is the sender). In the root `.env`: `NEXT_PUBLIC_CONTACT_EMAIL=you@yourdomain.com` (shown on `/contact` and the legal pages; a placeholder until set).

4. **Deploy** (from `functions/`; accept if the CLI asks to grant the function access to the secret):

   ```bash
   firebase deploy --only functions:submitContactMessage,functions:sendQueuedMail,firestore:rules
   ```

5. **Test it.** Send yourself a message from `/contact`. If nothing arrives, open that message's document in the `mail` collection: `delivery.state` and `delivery.error` say what happened (for example a wrong password).

Good to know: the emulator never sends real mail (to send real mail locally, put `SMTP_URI=...` in the gitignored `functions/.secret.local`). Firebase's "Trigger Email" extension is not used because Firebase Extensions shut down on 31 March 2027; sending is a small function in this repo instead (`functions/src/contact/mailer.ts`). Limits: 5 messages an hour and 20 a day per sender; failed sends are retried up to 5 times, while a wrong password or rejected address stops immediately with an error on the `mail` document.

Logs:
```bash
firebase functions:log
firebase functions:log --only checkScheduledPosts
```
or Console → Functions → pick function → Logs.

Delete a function that no longer exists in code: `firebase functions:delete <name>`.

### 7.4 Ask LinkedLoom assistant and Discovery Engine

Ask LinkedLoom (the panel in the app shell) is a tool-calling assistant: Gemini (`gemini-3.5-flash-lite`) with a fixed tool list, a per-conversation session and a confirm step for anything that publishes or is hard to undo. It needs only `GEMINI_API_KEY` (the same key as the editor). Without a key, in the emulators and in mock mode it falls back to the original guided flow, so local work needs nothing.

1. Rules: deploy `firestore.rules` (adds `workspaces/{id}/askSessions`, readable by its owner only, never writable by a client).
2. **TTL policy** (Console → Firestore → Time-to-live): collection group `askSessions`, field `expiresAt`. The privacy page says chats expire after 24 hours; without the policy they are only *ignored* after 24 hours, not deleted.
3. Daily cap: `ASK_DAILY_CAP` (default 100 messages per workspace per day, counted once per message however many model steps it takes). Every model call is metered in `usageRecords` (feature `ask.turn`), and each message is paid once, by credits first and then the workspace's default Gemini key (see `ai-core/billing-source.ts`). Paid with credits: a hold of `ASK_RESERVE_CREDITS` is taken before the first model call (the message is refused with "Not enough AI credits" if the balance can't cover it), then settled for the real cost, never less than 1 credit; the hold is released if no model usage was recorded. Clicking Confirm or Cancel on a prepared action is free. Discovery Engine calls are not charged to users. ⚠️ `gemini-3.5-flash-lite` has no entry in `ai-core/pricing.ts`, so cost is estimated with the conservative fallback price; add the real price and bump `PRICE_VERSION`.
4. Confirmations: `confirmAskLinkedLoomAction` runs the one action the assistant prepared (publish now, approve a draft, auto-publish on, Stop all, delete a persona, remove an AI key). It uses the `publish` rate bucket for publishing and `action` for the rest, and each action is claimed exactly once.

**Discovery Engine (optional, off by default).** Used by Ask (product knowledge search) and by Autopilot (ranking candidate articles in Step 2, grounding score for drafts in Step 6). Every call falls back silently to the existing behaviour when it is off, slow or failing.

1. Enable the **Discovery Engine API** and make sure billing is on (it draws on the project's Google Cloud credit).
2. Give the Functions service account `roles/discoveryengine.editor` (Console → IAM). No key file is used; calls run on Application Default Credentials.
3. Knowledge base for search: run `npm run export:ask-kb` in the repo root. It writes `tmp/ask-kb/*.md` (help-center answers, pages and deep links, product truth from `docs/DESIGN.md`, starter-guide steps, privacy policy) and refuses to write if anything looks like a secret. Upload the folder to a Cloud Storage bucket, then Console → Agent Builder → **Data stores → Create** (Cloud Storage, unstructured documents), pick that folder and note the Data Store ID. Re-run the export and re-import whenever product copy changes. Never put `.env` files, `functions/src`, HANDOFF, DEPLOYMENT or AGENTS in the bucket.
4. Set in `functions/.env.linkedloom` (names only here; see `functions/.env.example`): `DISCOVERY_ENGINE_ENABLED=true`, `DISCOVERY_ENGINE_PROJECT_ID`, `DISCOVERY_ENGINE_LOCATION` (default `global`), `DISCOVERY_ENGINE_DATA_STORE_ID`, and per feature `DISCOVERY_ENGINE_SUMMARY_ENABLED`, `DISCOVERY_ENGINE_RANK_ENABLED`, `DISCOVERY_ENGINE_GROUNDING_ENABLED`.
5. It is never used under the emulator or in mock mode unless `DISCOVERY_ENGINE_ALLOW_EMULATOR=true`. Not yet verified against a live project: check one search, one rank and one grounding call in the logs (`Discovery Engine …` warnings name the feature and a redacted error, never text) before relying on it.

## 8. Frontend

```bash
npm run lint
npm run build          # must pass before every deploy
```
Built in: `proxy.ts` sends signed-out visitors of app pages to `/login?next=…` and signed-in users away from login/register (a hint cookie `ll_session` only; real checks stay in the client guard, rules and functions). `next.config.ts` sends security headers including a **Content-Security-Policy**: when you add a new external service (analytics, a CDN, another API), add its host to the matching directive there, or the browser will block it (look for CSP errors in the console). Error pages: `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx`, `app/(dashboard)/error.tsx`. Password reset (`/forgot-password`) and email verification use Firebase Auth's built-in emails; customise them in Console → Authentication → Templates. The production domain must be in **Authorized domains**, or the emails are sent without the "continue" link back to the app.

Monitoring: `/admin/ops` (accounts with the `admin` claim; not linked in the sidebar) shows runs, AI spend, publishing problems, publisher heartbeat and stuck credit holds across all workspaces.
Deploy to your host (Vercel/other) from `prod-v2`. Set env vars there (§3). After first deploy:
1. Add the domain to Firebase Auth → Settings → **Authorized domains**.
2. Update LinkedIn/Reddit redirect URIs to the prod domain.
3. Set `REDDIT_REDIRECT_URI`/`LINKEDIN_REDIRECT_URI` in `functions/.env.linkedloom` (production URLs) and redeploy functions.

## 9. Local development / emulators

```bash
# terminal 1 (functions folder)
firebase emulators:start          # auth 9099, functions 5001, firestore 8080, storage 9199, UI 4000
# terminal 2 (root)
npm run dev
```
Point `NEXT_PUBLIC_API_URL` at `http://127.0.0.1:5001/linkedloom/us-central1` while using emulators.

### Seeded local data (start from a ready state, not from zero)

`functions/scripts/seed-emulator.mjs` creates a ready account through the real callables and saves a snapshot to `.emulator-data/` (repo root, gitignored, outside the deployed `functions/` folder). Run from `functions/` in PowerShell:

```powershell
npm run emulators:fresh   # first time only: empty emulators
npm run seed              # second terminal: seed + save snapshot (needs the emulators running)
# from then on:
npm run emulators         # starts from the snapshot every time; changes are discarded on stop
npm run emulators:keep    # same, but saves your changes on exit
npm run seed:reset        # wipe and re-seed (e.g. after schema changes), then restart with `npm run emulators`
```

Login: `demo@linkedloom.test` / `password123` (admin claim). The seed contains: Autopilot on with trial credits, persona "Founder voice" (active, real RSS feeds) and "Tech explainer" (paused), a company context file, draft/scheduled/published posts, demo drafts in the approval inbox (only if an AI key or `AI_PROVIDER_MOCK=true` is available), and a **placeholder** LinkedIn connection so "Approve & schedule" works. Publishing with the placeholder fails at LinkedIn on purpose; reconnect LinkedIn in Settings to test real publishing.

Landing page media: `npm run capture:landing` (functions folder, with the emulators and `npm run dev` running) seeds its own example account (`media@linkedloom.test`, example.com sources, no AI calls) and saves light/dark screenshots and a short approve video to `public/landing/`. Re-run it after visible UI changes and review the files before committing.

Images on LinkedIn posts are fetched with the same SSRF guard as research (`safeFetchImage`), so with the emulators an image stored in the Storage emulator (127.0.0.1) only attaches when `RESEARCH_ALLOW_LOCALHOST=true` is set for the emulator.

If functions fail to load with "Timeout after 10000" on a cold start, set `$env:FUNCTIONS_DISCOVERY_TIMEOUT = "60"` before starting the emulators.

### Tests (functions folder)

```bash
npm test             # ~310 unit tests (persona validation, pricing, redaction, SSRF guard, research, schedule math, workflow, publishing, prompts, rate limits, ops alerts), no emulator needed
npm run lint         # ESLint 9 flat config (functions/eslint.config.mjs), correctness rules only
npm run test:rules   # Firestore rules tests in the emulator (needs Java)
npm run test:e2e     # builds, then the emulator suites (~145 tests): callables, credits, research, scheduling, durability, approval & publishing, contact, and security.e2e (cross-tenant, key leaks, prompt injection, SSRF, rate limits, slot races, ops)
```
`test:e2e` runs on the offline project `demo-linkedloom-test`; `functions/.env.demo-linkedloom-test` switches AI providers to a deterministic mock (no real AI calls, no keys needed) and lowers the editor daily cap to 3 so the cap can be tested.
Windows gotcha: run the test scripts from PowerShell or cmd, not Git Bash. Under Git Bash every vitest file failed before running with `TypeError: Cannot read properties of undefined (reading 'config')` (seen 2026-11-17, vitest 5.0.4, Node 24); the same commands pass from PowerShell.
Windows gotcha: after `emulators:exec` finishes, the Firestore emulator (a `java` process on port 8080) sometimes keeps running, and the next run fails with "port taken". Find it with `Get-NetTCPConnection -LocalPort 8080 -State Listen` and stop that `java` process.

CI: `.github/workflows/ci.yml` runs on every push/PR (web typecheck + unit tests + build, functions build + lint + unit tests, rules tests). `.github/workflows/e2e.yml` runs the emulator suite nightly and on demand (Actions → E2E → Run workflow). Neither deploys anything or needs secrets.

## 10. Release checklist (copy/paste)

What is still missing before a first launch is listed in [`HANDOFF.md` §2](HANDOFF.md#2-whats-missing-before-launch).

```text
[ ] git status clean, on prod-v2, feature branch merged in (fast-forward)
[ ] root: npm run typecheck && npm test && npm run build
[ ] functions: npm run build && npm run lint && npm test && npm run test:rules   (PowerShell)
[ ] functions: npm run test:e2e (or the nightly E2E workflow is green)
[ ] functions/.env.linkedloom has all production values (§3), redirect URIs = production URLs, secrets set (SMTP_URI)
[ ] cd functions && npm run check:env     (must end with READY)
[ ] firebase deploy --only firestore:rules,firestore:indexes,storage      (wait for the index builds)
[ ] firebase deploy --only functions
[ ] frontend deployed, NEXT_PUBLIC_* set on the host; production domain in Firebase Auth → Authorized domains
[ ] smoke test: register, verify email, reset password, create and schedule a post, connect LinkedIn,
    create a persona, run research, approve a draft, see it publish; open /admin/ops with an admin account
[ ] check the function logs for errors
```

## 11. Knowledge graph (optional)

`graphify-out/` is generated locally and is gitignored. Rebuild after big changes: `/graphify . --update` in Claude Code.

## 12. Related docs

- [`README.md`](../README.md): what the product is and how to run it
- [`AGENTS.md`](../AGENTS.md): rules for coding agents and the code map
- [`HANDOFF.md`](HANDOFF.md): status, what's missing before launch, next builds, decisions and gotchas
- [`DESIGN.md`](DESIGN.md): design system, public pages and accessibility
