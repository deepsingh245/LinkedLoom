# LinkedLoom: handoff

Where the project stands, what's missing before launch, what to build next, and the decisions and gotchas worth knowing. Start with [`README.md`](../README.md) for what the product is and [`AGENTS.md`](../AGENTS.md) for the rules and the code map. Last updated 2026-12-13.

## 1. Where things stand

| | |
|---|---|
| Branches | Work happens on `feature/autopilot`. **`prod-v2` is production** and is a fast-forward behind it. `main` is stale (only the old tanstack merge and its revert): never merge into it. |
| Deployed | **Nothing with Autopilot is deployed.** Rules, indexes, functions and frontend are all still local. |
| Real-world runs | **None.** Every test uses the mock AI and fixture feeds in the emulators. Never tried: a real Gemini/OpenAI call, real RSS feeds, web-search grounding, a real LinkedIn post. |
| Git | The owner does all git. No agent commits or pushes unless asked in that moment. |

**Built and tested in the emulators**

| Area | State |
|---|---|
| Core app: editor with live previews, AI writer (topic and rephrase), image generation, calendar, posts library, analytics, LinkedIn and Reddit publishing | working |
| A1 workspaces, personas, Stop all, security rules | done |
| A2 AI providers (Gemini, OpenAI), BYOK, credits ledger, metering, test generation | done |
| A3 research (RSS and grounded search), safe fetch, claim extraction, verification, drafts, company context, "try a demo" | done |
| A4 scheduled, durable research (Cloud Tasks steps, dispatcher, reaper) | done |
| A5 approve, next free slot, exactly-once LinkedIn publishing, opt-in auto-publish, reconciliation | done |
| Launch hardening: instance caps, per-user rate limits, edge redirects, error pages, CSP and security headers, password reset, email verification, LinkedIn expiry notice, `/admin/ops` plus hourly alerts, security e2e suite, CI | done |
| Public pages redesign with real product media | done |
| Starter Helper (first-visit tour and Help replay) | done locally |
| Multiple workspaces per user | **not started** (§5) |
| A6 payments | **not started** |
| Reddit | integration exists, **on hold** (§7) |

**Test results** (functions from PowerShell, see §8): unit **230/230**, rules **13/13** (not re-run after the hardening, rules unchanged), e2e **143/144**, web unit tests 48/48, `tsc` and `next build` clean. The one failing e2e test is `contact.e2e` "limits each sender to 5 messages an hour": the error code and message match what the code throws, and it predates the hardening, so it looks like a matcher problem in the test; not investigated.

## 2. What's missing before launch

**Needs you (console, keys, decisions)**

1. **Deploy**, in this order: `firebase deploy --only firestore:rules,firestore:indexes,storage` (from `functions/`), then functions, then the frontend from `prod-v2`. Details and one-time setup (Cloud Tasks, Secret Manager, TTL policies, IAM): [`DEPLOYMENT.md`](DEPLOYMENT.md). Production values go in `functions/.env.linkedloom` (fill the empty keys: AI key, LinkedIn client id/secret and production `LINKEDIN_REDIRECT_URI`, contact and ops emails). The localhost LinkedIn redirect lives in `functions/.env.local`, so local runs keep working. Run `cd functions && npm run check:env` before deploying: it names anything still empty or unsafe, without printing values.
2. **Real smoke test** on the deployed project with real keys, a real feed and one real LinkedIn post from a test account. Also try the editor AI with real Gemini: unfamiliar products, vague topics, "give me your API key".
3. **Prices and model ids are placeholders** (`functions/src/ai-core/pricing.ts`, `registry.ts`). Verify against the Gemini and OpenAI pages and bump `PRICE_VERSION` before charging anyone. Web-search grounding is billed per query and its availability must be confirmed.
4. **Settings to fill in:** `NEXT_PUBLIC_CONTACT_EMAIL` (legal pages), `SMTP_URI` secret and `CONTACT_INBOX_EMAIL` (contact form and ops alerts), optionally `OPS_ALERT_EMAIL`. Add the production domain to Firebase Auth **Authorized domains**.
5. **App Check:** needs a reCAPTCHA key registered in the console, then a small change in `lib/firebase.ts`.
6. **Console:** budget alerts, Firestore backups, TTL policies on `researchItems.expireAt`, `artifacts.expireAt` and (optionally) `oauthStates`.
7. **Legal copy:** the privacy policy no longer describes Reddit as live (it says publishing to Reddit is on hold and keeps the data-handling promises for anyone who connected earlier). **Still to do:** `app/(legal)/terms/page.tsx` has Reddit wording, and `lib/marketing.ts` (`START_FREE_PROMISE`) still says "LinkedIn, X, and Reddit", which contradicts the product-truth rule in `docs/DESIGN.md`. Decide with the owner, then change both (Ask's knowledge export deliberately leaves terms and marketing out until then).
8. **Stray accounts** from the old LinkedIn login flow (LinkedIn-only email, empty workspace) were never merged. List `users` documents that have `linkedin` but no personas or posts and decide case by case.
9. **Manual browser pass** with the seeded emulators: the A4 run dialog and auto-research setting, the A5 screens (approve, reschedule, unschedule, auto-publish, needs-check, MISSED, republish), and the editor rephrase plus Undo.

**Still to build**

10. **Multiple workspaces** (§5), then **payments (A6)** (§6). Billing must assume multiple workspaces.
11. **Posting to a LinkedIn Company Page** needs LinkedIn's Community Management API (a review). Today the app posts only as the person (`w_member_social`, `urn:li:person`).
12. **No LinkedIn token refresh:** standard apps get none, so the 60-day token needs a reconnect. The app warns 7 days ahead.
13. Load tests, structured logging and a monitoring dashboard beyond `/admin/ops`.

**Starter Helper.** On the first eligible authenticated dashboard visit, a three-step guide highlights Create post, Posts and Calendar, with Autopilot as a fourth step when enabled. Help & contact has Start guide for replay. State is stored in versioned localStorage per user ID and browser/device. Later saves the visible step; a third distinct sign-in shows one Continue setup guide prompt. Only explicit successful email/Google sign-in or registration actions increment the count, so refreshes, route changes, token updates and opening another tab stay quiet. Existing accounts with no local guide state get the tour on their first eligible visit in that browser. Autopilot has a separate eight-topic page guide (setup, personas, draft inbox when present, company context, research runs, Stop all, settings, plus an overview). It opens on the first three distinct visits while unfinished, saves the visible step after Later, and has its own Start guide button on the Autopilot page. Its versioned state is also local to the user and browser.

**Small known issues**

- `// TODO` comment at the top of `lib/firebase.ts`.
- `functions/firebase.json` has `supportEmail: support@undefined.firebaseapp.com`.
- `ai.ts` falls back to project id `linkedloom` when `PROJECT_ID` is unset (harmless while it is the real project).
- `lib/firebase/storage.ts` logs full download URLs with `console.log`.
- `localStorage["draft_post"]` is not cleared on logout.
- Post queries in `lib/firebase/posts.ts` have no `limit()`: all of a user's posts load at once.
- `oauthStates` documents are only deleted on use; add a TTL policy or a cleanup job.
- The unused landing mockups (`PersonaMock`, `SourcesMock`, `QueueMock`) can be deleted.
- Functions lint passes with about 110 `any` warnings.

## 3. How Autopilot works (reference)

**Idea.** A *persona* (role, audience, tone, topics, feeds, posting windows, credit limit) researches the web, writes sourced and fact-checked LinkedIn drafts and queues them for review. LinkedIn only, approval by default, auto-publish opt-in per persona. Feature flag: `NEXT_PUBLIC_AUTOPILOT_ENABLED`.

### 3.1 Research pipeline and durable execution (`functions/src/autopilot/`)

```text
dispatchResearch (every 10 min) → reads researchSchedule where nextRunAt <= now (a server-only index; never scans workspaces)
   per entry, in a transaction: claim the slot, advance nextRunAt, apply guards.
   A guard that blocks writes a "skipped" run with a reason: too many pending drafts (6), too few credits
   (managed billing only), daily run cap, previous run still going. Runs more than 4 h late, the kill switch and
   unschedulable personas are skipped silently.
   startRun → workflowRuns/{runId} (queued, persona snapshot) + runLocks/{personaId} lease + first Cloud Task "discover"
researchStep (Cloud Tasks worker, 3 retries, 10 concurrent) runs ONE step per task:
   discover → filter → fetch → extract → generate → verify → store
   each step: skip if already completed · cancel/kill-switch/pause check · extend lock · run · checkpoint · enqueue next
   transient error → rethrow so Cloud Tasks retries (last attempt fails the run); out of credits/limits → partial,
   jump to store; bad config or rejected key → fail now
reapResearchRuns (every 15 min) → re-queues a stuck step up to twice, then fails the run
reconcileResearchSchedule (daily) → rebuilds the schedule index from personas
```

- Schedule math (`scheduling/next-run.ts`): DST-safe; research starts 90 min before each posting window, one run per window, for the first `postsPerDay` windows.
- `finalizeRun`: the first finalizer wins; the final status and the lock release are one transaction. Each step **assigns** (never increments) its stats and reads the previous step's artifact. Artifacts live in `workflowRuns/{id}/artifacts` (server-only, expire after 24 h, deleted when the run ends).
- Credits on retry: `reserveCredits` re-holds a released reservation, and failed-call usage records have their own ids, so a successful retry is charged exactly once.
- Drafts need distinct sources (`minSourceCount`), links and fetch times, fact-checking against the cited text, dedupe against recent posts, and company context only for statements about the author's own company.
- Mock AI markers for tests (emulator only, `AI_PROVIDER_MOCK=true`): `[mock:fail-once]`, `[mock:ambiguous]`, `[mock:rate_limit]`, `[mock:bad_request]`, `[mock:slow]`, `[mock:hold]` (blocks until `_mockFlags/release-hold` exists), `[mock:unsupported]`, `[mock:invent-number]`, `[mock:leak]`, `[mock:no-claims]`, `[mock:irrelevant]`, `[mock:not-a-post]`, `[mock:empty-post]`, `[mock:url=…]`.

### 3.2 AI, credits and keys (`functions/src/ai-core/`, `billing/`)

- Two billing modes: **managed credits** (LinkedLoom's key, credits deducted) and **BYOK** (the user's Gemini or OpenAI key). BYOK keys go to Google Secret Manager (`byok-<workspace>-<connection>`); Firestore keeps only a reference and a key hint, and the key is never returned.
- Credits are an append-only ledger with reservations. Reserve the worst case, settle the real cost, release the rest; `sweepCreditReservations` releases holds that never settled. 100 credits is about $1 illustratively, with a 1.3 margin. New workspaces get 200 trial credits, and **every workspace is topped up to 200 free credits on the 1st of each month** (`grantMonthlyCredits`, ledger id `monthly-YYYYMM` as the once-a-month marker; granted lazily from `ensureWorkspace` and by the scheduled `refillCreditsMonthly`; top-up, so unused credits don't stack).
- **Who pays for AI** (`ai-core/billing-source.ts`, one rule): a persona with a pinned key uses it; `billing: "credits"` = credits only; otherwise (the workspace default, also Create Post and Ask) **credits first, then the workspace's default key, else the call stops** with an `out_of_credits` error (`details.kind`; the message offers AI keys, the refill date and Contact us, and there is no purchase flow yet). The default key is the first active Gemini key added (`aiConnections.isDefault`), changed with `setDefaultAIConnection`; removing it promotes the oldest other working Gemini key. A key the provider rejects during a real call is marked `invalid`. OpenAI keys are "coming soon" (`BYOK_OPENAI_ENABLED`; the mock AI under the emulators allows them so those paths stay testable). **Image generation is charged credits** (`generateImage` holds `IMAGE_RESERVE_CREDITS`, settles the real cost, releases on failure) and only ever uses credits, because it runs on our Google Cloud project and a user's key can't pay for it. Create Post text stays uncharged while credits exist; it is only blocked when neither credits nor a default key are left.
- Editor AI text (post writer, image prompt) is **metered but not charged**; images are charged credits (see above). Daily caps apply per workspace (`EDITOR_TEXT_DAILY_CAP` 100, `EDITOR_IMAGE_DAILY_CAP` 30). BYOK calls are capped separately (`BYOK_DAILY_CALL_CAP` 200).
- Heavy SDKs (`openai`, `@google/genai`, `secret-manager`, `cheerio`, `vertexai`, `nodemailer`) are lazy-loaded with `require()` inside functions. Eager imports once pushed function discovery past Firebase's 10 s limit.
- **Discovery Engine** (`ai-core/discovery-engine.ts`, optional, off by default, `DISCOVERY_ENGINE_*`): product-knowledge search for Ask, candidate ranking in research Step 2 (`autopilot/research/discovery.ts` `rankShortlist`, reorders only, never drops) and a grounding score for drafts in Step 6 (blended into `qualityScore` at 20%, never accepts or rejects a draft). Every call returns `null` on any problem and the old behaviour continues. Billed to the GCP project, not to user credits. **Live behaviour not verified yet.**

### 3.3 Editor AI writer (`functions/src/editor/`)

- `post-prompt.ts`: input is validated (tone whitelist, topic up to 2,000 characters, rephrase text up to 3,000, integer length 100–3,000, plain-word language). All rules live in the system prompt; the user's text goes in a separate fenced and escaped `<<<USER_INPUT>>>` block. The model answers `{ kind: "post" | "not_a_post", post, reason }`.
- **It refuses only clear misuse** (asking for keys or secrets, code or essays instead of a post, hacking or other harmful help). Everything else gets a post: vague, short or misspelled topics, questions, and products the model doesn't know (told not to invent facts). A stricter first version wrongly refused "features added by google antigravity"; keep it loose.
- "Rephrase my text" keeps the author's meaning and length, with Undo in the UI. Usage feature name `editor.rephrasePost`.
- `image-prompt.ts` guards `enhanceImagePrompt` the same way. `ai-core/fence.ts` (`escapeBlockText`) is the shared escaper, also used for web sources and company context.

### 3.4 Approval and publishing (`autopilot/approval/`, `publishing/`)

- **Approve:** `approveContent` puts the draft in the persona's next free slot (inside the transaction, so simultaneous approvals can't double-book), or at a chosen time (at least 2 minutes ahead, at most 60 days). It writes `posts/autopilot_<contentId>` (`SCHEDULED`, `source: "autopilot"`) and marks the draft approved. Refused for: kill switch off, demo drafts, rejected or archived-persona drafts, LinkedIn missing or expired, already publishing or published. Re-approving reschedules; `unscheduleContent` puts it back in review; rejecting a scheduled draft is refused.
- **Free slot:** the first `postsPerDay` windows per local day in the persona's time zone, at least 15 minutes ahead, skipping windows that hold any queued or published post of the user, 14-day horizon.
- **Auto-publish:** `persona.publishing.approvalMode` is `manual` or `automatic`. Create always stores manual; only `setPersonaApprovalMode` (with `acknowledge: true`, Autopilot on, LinkedIn connected) switches it. After a run stores drafts, those with a quality score of at least 70 are approved through the same path, re-checking the live persona, the kill switch and LinkedIn.
- **Publisher** (`checkScheduledPosts` every 10 min → `runPublishSweep`): claims a due post in a transaction (`PUBLISHING` plus a lease), publishes each platform once and saves each result immediately. Outcomes: `PUBLISHED`, `RETRY_PENDING` (temporary errors, up to 3 attempts, 5/15/45 min), `PARTIAL`, `FAILED`, or **`RECONCILIATION_REQUIRED` for ambiguous errors, which are never auto-retried**: the app asks the user "is it live?" (`resolvePublishCheck`). Expired leases move to `RECONCILIATION_REQUIRED`.
- **Late posts:** a post more than 3 hours late (`PUBLISH_MAX_LATE_MS`) is not auto-published: it becomes `MISSED` and the user chooses Publish now, Reschedule or Unschedule. The UI shows "Overdue" after 30 minutes and a banner when the scheduler heartbeat (`system/publisher.lastRunAt`, written only after a fully successful sweep) is older than 30 minutes.
- **Republish:** `republishPost` re-publishes one network of a published post (behind a duplicate warning); other networks are untouched.
- **Rules:** clients may only write `DRAFT` or `SCHEDULED` and never server fields (`results`, `publishLease`, `attempts`, `publishedAt`, `nextAttemptAt`, `publishedUrl`, `error`, `source`, `contentItemId`, `personaId`, `workspaceId`, `approvedBy`, …). An approved Autopilot post can only be moved through the callables.
- LinkedIn HTTP endpoints (`publishToLinkedIn`, `getLinkedInAnalytics`) verify the Firebase ID token and ignore any `userId` in the body. Posts carry `platforms: ["linkedin" | "reddit"]`; legacy posts without it go to every connected network.
- `safeFetchImage` fetches post images with the same SSRF guard as research (image types only, 8 MB).

### 3.5 LinkedIn sign-in and connect (`functions/src/linkedin.ts`, `linkedin-identity.ts`)

- `getLinkedInAuthUrl` takes the user's ID token when there is one: with it the OAuth state is a **connect** (always attaches to the logged-in account), without it a **login**. States are one-time and expire after 10 minutes.
- **Login** order: `linkedinIdentities/{sub}` (server-only) → an account with a *LinkedIn-verified* email matching an *email-verified* account → create. It refuses an unverified LinkedIn email, an existing account whose own email is unverified (409, to prevent pre-registration takeover), and an account already tied to another LinkedIn profile.
- **Connect** refuses a LinkedIn profile already linked elsewhere; switching profiles releases the old link.
- One callback component serves `/linkedin/callback` (the URL in `LINKEDIN_REDIRECT_URI`) and `/integrations/linkedin/callback`.

### 3.6 Hardening layer

- `functions/src/global-options.ts`: 10 instances per function (`FUNCTIONS_MAX_INSTANCES`), scheduled jobs 1.
- `shared/rate-limit.ts`: per-user burst limits on every non-AI callable and the LinkedIn endpoints (`RATE_LIMIT_WRITES_PER_MIN` 60, `ACTIONS` 30, `PUBLISH` 10, `READS` 120; 0 turns one off). State in server-only `rateLimits/*`; the test env raises them to 1000.
- `ops/summary.ts` (`getOpsSummary`, admin claim) feeds `/admin/ops`; `ops/alerts.ts` (`opsAlerts`, hourly) emails through the `mail` queue when failed runs, AI spend, publish problems, a silent publisher or stuck credit holds cross a threshold (`OPS_ALERT_*`).
- `proxy.ts` (Next 16 "proxy", formerly middleware) redirects with a hint cookie `ll_session`; the real checks stay in the client guard, the security rules and the functions. `next.config.ts` sends the CSP and other headers: when adding an external service, add its host there.
- `functions/test/security.e2e.test.ts` covers cross-tenant isolation, key leaks, prompt injection, SSRF, rate limits, slot races and the ops summary.

### 3.7 Data model

All Autopilot data is under `workspaces/{uid}` (`workspaceId == uid` today). Clients **read** (owner only); every write goes through callables.

- **Client-readable:** `askSessions` (own conversations only), `personas`, `settings/config` (kill switch), `members`, `auditLogs`, `aiConnections`, `creditWallets/main`, `creditLedger`, `creditReservations`, `usageRecords`, `personaUsage`, `workflowRuns`, `contentItems`, `researchItems`, `contextDocs`.
- **Server-only:** `aiConnectionSecrets`, `runLocks`, `usageCounters`, `workflowRuns/*/artifacts`, `contextTexts`, and top-level `researchSchedule`, `rateLimits`, `system/*` (except the readable `publisher` heartbeat), `linkedinIdentities`, `oauthStates`, `contactMessages`, `contactRateLimits`, `mail`, `_emulatorSecrets`, `_mockFlags`.
- Drafts leave Autopilot through `approveContent` (→ `posts/autopilot_<id>`) or `exportContentToDraft` ("Send to my drafts" → a plain `DRAFT`).
- Rules: `functions/firestore.rules`, `storage.rules`. Indexes: `functions/firestore.indexes.json` (collection-group overrides for `personas.research.autoRun`, `workflowRuns.status`, `workflowRuns.createdAt`, `usageRecords.createdAt`, plus `posts` and `creditReservations`).

### 3.8 Ask LinkedLoom assistant (`functions/src/ask-linkedloom/`)

- One callable, two engines. With a live `GEMINI_API_KEY` (and not mock mode) `askLinkedLoom` runs the tool-calling assistant (`assistant.ts`). Under the emulators, in mock mode or with `ASK_LINKEDLOOM_LOCAL_ADAPTER` it keeps the original guided persona flow (`turn.ts` `processAskTurn`), so local work and the old tests need no key. In mock mode a `[mock:tool name {json}]` marker in the message scripts the model and routes to the assistant (this is how the e2e and Playwright tests drive it).
- **Tools** (`tools/registry.ts`, one table): tier 1 read-only (knowledge search, overview, posts, analytics, personas, drafts, runs, AI keys; at most 4 per message); tier 2 reversible writes (draft, schedule, persona (paused, manual), pause/resume/archive, run research, edit draft…; at most 3 per message); tier 3 confirm-first (`publishPostNow`, `approveDraft`, `turnOnAutoPublish`, `stopAutopilot`, `deletePersona`, `revokeAiConnection`): `prepare` validates and describes, the arguments are stored server-side in the session, and only `confirmAskLinkedLoomAction` runs them (`pending → executing → done|cancelled|failed`, claimed once in a transaction, 10 minute expiry). Tier 4 (API keys, Reddit, admin, billing) has no tools. The model never supplies a uid or workspace id; callables are reused through `tools/deps.ts` `invoke` (`onCall(...).run`), so their validation, rate limits and audit apply.
- Autopilot tools are offered only when the browser says Autopilot is on (`autopilotAvailable`, from `NEXT_PUBLIC_AUTOPILOT_ENABLED`) and the workspace kill switch is not off.
- Tool results and knowledge snippets are fenced (`escapeBlockText`) and the system prompt says they are data. A pasted API key or token is refused before any model call and never stored.
- Conversations: `workspaces/{uid}/askSessions/{id}` (server-written, owner-readable, last 16 messages, `expiresAt` +24 h; needs a TTL policy). Server post helpers: `functions/src/posts/service.ts` (mirrors the client post rules).
- Metering: every model step goes through `runAITools` (usage records, feature `ask.turn`); the daily cap (`ASK_DAILY_CAP`, 100) is taken on the first step of a message only. **Credits:** each message is charged once (`createLiveDriver` `begin`/`finish`): a hold of `ASK_RESERVE_CREDITS` before the first step (refused with `resource-exhausted` if the balance is short), settled for the real cost with a 1-credit minimum, released if nothing was used. When credits are used up the message runs on the default Gemini key instead (no hold, usage recorded as `byok`). Confirm/Cancel clicks are free; the steps themselves run with `chargeCredits: false`. `gemini-3.5-flash-lite` still has no price in `pricing.ts`, so the fallback price decides the cost until it is added.

## 4. Decisions (don't relitigate without the owner)

- **LinkedIn only.** Reddit is on hold. Manual approval is the default; auto-publish is opt-in per persona, off by default, behind a confirmation.
- Never loosen `functions/src/autopilot/research/safe-fetch.ts` (SSRF guard). `RESEARCH_ALLOW_LOCALHOST` works only when `FUNCTIONS_EMULATOR === "true"`.
- Managed AI keys stay in `functions/.env.linkedloom`; users' own keys go to Secret Manager.
- Automatic research is opt-in per persona; "Stop all" stops research and approvals but posts already scheduled stay queued until unscheduled.
- Fetched article text is stored temporarily (24 h) and the privacy page says so.
- The production branch is `prod-v2`; `main` is not used.
- The public pages never claim more than what is built (see [`DESIGN.md`](DESIGN.md)).

## 5. Next build: multiple workspaces

Agreed 2026-10-27, not started; do it **before billing**. The owner runs several products (Kryvex, LinkedLoom) and wants one workspace each, each with its own Autopilot.

**Why it is cheaper than it looks:** personas, drafts, runs, keys, credits and context files already live under `workspaces/{id}/…`, and the rules already authorise through `members/{uid}`. The work is in the places that assume *workspace id = uid*: every callable calls `ensureWorkspace(uid)` (about 28 sites), `posts` are per user, trial credits and editor caps are granted per workspace, and the client passes `user.uid` as the workspace id in about 40 files.

**Owner decisions:** everything is per workspace (Autopilot, drafts, library, calendar, analytics) · trial credits **once per user** · at most 5 active workspaces, owner-only (no teammates) · archive instead of delete · one shared LinkedIn login for all workspaces now, "post as profile or page" per workspace later.

**Design**

1. **Model.** `workspaces/{id}` gets `{ name, ownerId, type: "personal" | "project", status: "active" | "archived" }`. The existing workspace keeps id = uid (type personal, renamable); new ones use auto-ids. New callables in `functions/src/autopilot/workspaces.ts`: `listWorkspaces` (collection-group query on `members.uid`, needs an index override; creates the personal workspace if missing), `createWorkspace`, `renameWorkspace`, `archiveWorkspace`, `restoreWorkspace`. Archiving is refused while posts are queued or publishing, turns the kill switch off, and makes the workspace read-only.
2. **Every callable takes a workspace.** `workspaceRequest(request, schema)` in `shared/callable.ts` strips an optional `workspaceId` before zod parsing (so the `.strict()` schemas stay unchanged) and calls `resolveWorkspace(uid, id?)`. No id means the personal workspace, so old clients and the existing tests keep working; an id requires membership and an active workspace, and answers not-found or permission-denied without revealing existence. Background jobs already key off `workspaceId` and need no change. Publishing callables audit into the post's workspace.
3. **Credits and caps.** (Monthly free credits must then also be granted once per user per month, not per workspace: key the `monthly-YYYYMM` marker on the user.) Trial credits are granted once per user: the wallet transaction reads a server-only `trialGrants/{uid}` marker; later workspaces start at 0 credits (the dialog says so and points to AI keys, which are per workspace). Editor daily caps become per user (`userUsageCounters`).
4. **Posts become workspace-scoped.** Every post carries an immutable `workspaceId` (rules allow it on create only for workspaces the caller belongs to); `occupiedSlots` filters by workspace (new composite index); old posts are backfilled lazily into the personal workspace by `listWorkspaces`, in batches of at most 400.
5. **Client.** A `WorkspaceProvider` (selected id kept in `localStorage`) mounted between `AuthProvider` and `Shell`; a switcher replacing the static "My Workspace" card in `Sidebar.tsx` (switch, new, rename, archive); data hooks read the workspace themselves; on switch, clear `draft_post` and leave persona detail pages.
6. **Deliberately unchanged:** LinkedIn tokens and identity stay user-level; Reddit stays user-level.

**Order:** backend foundation → convert callables and post writers → lazy backfill → client → tests and docs. **Verify:** new `workspaces.process.test.ts` (create/list/rename/archive, the 5-workspace limit, membership isolation for every callable family, trial credits only once, archive blocked by queued posts, backfill, shared editor cap), extended rules tests, and the existing e2e suites unchanged (they call without `workspaceId`). Deploy rules and indexes first, then functions, then the frontend.

**Out of scope:** teammates and roles, hard delete, per-workspace LinkedIn tokens or Page posting, per-workspace Reddit, a shared user-level AI-key store.

## 6. Later builds

- **A6 payments and rollout:** a way to buy credits (billing must assume workspaces: wallet per workspace, trial once per user), App Check, load tests, a staged rollout. Prices must be verified first (§2).
- **Company Page posting:** a per-workspace `linkedinAuthor { type, urn, name }` setting, `urn:li:organization:<id>` as the author for posts and image uploads, scopes `w_organization_social` and `r_organization_admin`, Page analytics fetched separately. Needs the Community Management API approval first.
- **Preferences still not implemented** (Settings → Preferences): density (comfortable/compact), smart suggestions, the six notification toggles (start with one "post published/failed" email), two-factor authentication. Working today: theme, animations, default tone, content language, auto-hashtags. Open ideas: prefill new personas from these preferences (the tone lists differ and need mapping), a shared language list, write only the changed preference key instead of the whole object, validate preferences in rules if they ever gate server behaviour.
- **Product ideas not built:** images in Autopilot drafts, other networks, analytics-driven suggestions.

## 7. Reddit (on hold)

Built: OAuth connect and disconnect, publish, scheduler hook and analytics in `functions/src/reddit.ts`, plus the settings and callback pages. Tokens live in `users/{uid}/connections/reddit`; `users/{uid}.reddit` holds the username. It is on hold because Reddit's API access needs approval and its policies conflict with automation.

To resume:

1. Request API access under Reddit's Responsible Builder Policy with an honest use case: user-initiated tool, posts only to the user's own account, reads only the user's own posts, no scraping, no AI training on Reddit data.
2. Create a **web app** at reddit.com/prefs/apps. Redirect URIs must match exactly: `http://localhost:3000/integrations/reddit/callback` and the production equivalent.
3. Set `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_REDIRECT_URI` and `REDDIT_USER_AGENT` (`web:linkedloom:1.0 (by /u/<your_reddit_username>)`) in `functions/.env.linkedloom` (see `functions/.env.example`), then deploy `getRedditAuthUrl`, `exchangeRedditToken`, `publishToReddit`, `disconnectReddit`, `getRedditAnalytics` and `checkScheduledPosts`.
4. Test: Settings → Profile → Reddit → Connect, then check `users/{uid}.reddit` and the connection document.

Already enforced in code: a unique User-Agent, 429 retry with `Retry-After`, a per-user cap of 5 posts per day, no auto cross-posting, user identity only from the verified ID token, `disconnectReddit` revokes tokens and deletes data, analytics only for the user's own non-removed posts, and no Reddit content is ever sent to an AI model (keep it that way). Still to do by hand: warn users that many subreddits ban AI-generated posts, and make sure the privacy policy and terms match what is stored. Reddit's analytics numbers were never made honest.

## 8. Gotchas

- **Run tests from PowerShell, not Git Bash.** Under Git Bash every vitest file fails with a misleading `Cannot read properties of undefined (reading 'config')`. Inside `emulators:exec`, use `npm exec -- vitest …`.
- **Leftover emulator:** after `emulators:exec` the Firestore emulator (`java` on port 8080) sometimes keeps running and the next run says "port taken". Find it with `Get-NetTCPConnection -LocalPort 8080 -State Listen` and stop that process.
- **Emulator start problems:** a bad `JAVA_HOME` makes Pub/Sub fail (start with `--only auth,firestore,functions,storage`); "Failed to load function definition … Timeout after 10000" on a cold start → `$env:FUNCTIONS_DISCOVERY_TIMEOUT = "60"`.
- **The functions emulator is slow and serial.** Don't write timing-sensitive e2e tests; use the injectable `enqueue` of `processStep`, `reapStuckRuns` and `startRun` (see `test/workflow.process.test.ts`) or the `[mock:hold]` marker.
- **Emulator export on Windows** can fail with `EPERM` on the final rename because the functions file watcher locks the temp folder; the seed script copies the export itself. `functions/firebase.json` ignores `scripts` and `firebase-export-*`.
- **ngrok:** the app in emulator mode talks to `127.0.0.1`, so it only works on this PC. A remote browser (an AI agent's cloud browser, a phone) gets `auth/network-request-failed`. Use the real project for that, or test locally.
- **Seeded demo data:** `npm run emulators:fresh`, then `npm run seed`; from then on `npm run emulators` starts from the snapshot in `.emulator-data/`. Login `demo@linkedloom.test` / `password123` (admin claim, placeholder LinkedIn connection, so Approve works but a real publish fails by design).
- **Landing media:** `npm run capture:landing` (from `functions/`, emulators and `npm run dev` running) re-captures `public/landing/` from its own example account.
- **Windows scripting:** in PowerShell, `+` binds looser than `,`, so wrap string concatenations in parentheses when building arrays of replacement pairs; prefer the editor tools for multi-line edits.
- **Playwright UI and accessibility tests** (`e2e/`, `npm run test:ui`, `npm run test:a11y`) need the dev server and the emulators; details in [`DESIGN.md`](DESIGN.md).
