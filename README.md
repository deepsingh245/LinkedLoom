# LinkedLoom

A web app that helps professionals and founders keep a consistent presence on **LinkedIn**. Write posts with AI help, preview them as they will look on LinkedIn, schedule them on a calendar and let LinkedLoom publish them. Or turn on **AI Autopilot**: personas research the sources you choose, write sourced and fact-checked drafts, and queue them for your approval.

> **Private, proprietary project** (not open source), with a single owner. Tagline: "LinkedIn posts that start with research, not a blank page."

| | |
|---|---|
| **Production branch** | `prod-v2` (feature work on `feature/*`; `main` is stale, don't use it) |
| **Firebase project** | `linkedloom` |
| **Status** | Pre-launch: built and tested locally, not deployed. See [`docs/HANDOFF.md`](docs/HANDOFF.md) |

## Where to find things

| I want to… | Read |
|---|---|
| Understand the product (also good to paste into an AI assistant) | this file |
| Know the rules for coding agents and get a map of the code | [`AGENTS.md`](AGENTS.md) |
| Deploy, set environment variables, run the emulators and tests, set up contact email | [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) |
| Know what's built, what's missing before launch, what to build next, decisions and gotchas | [`docs/HANDOFF.md`](docs/HANDOFF.md) |
| Change the UI, the public pages or accessibility | [`docs/DESIGN.md`](docs/DESIGN.md) |
| See every environment variable | [`.env.example`](.env.example) and [`functions/.env.example`](functions/.env.example) |

## 1. Two ways to use it

1. **Write it yourself, with AI help.** Content Studio generates or rephrases a post with Gemini, previews it as it will appear on LinkedIn, and saves it as a draft, schedules it or publishes it now. A background job publishes due posts; engagement shows in Analytics.
2. **AI Autopilot (early access).** You define *personas*: a writing voice plus a research brief. Each persona reads your sources, finds fresh relevant stories, writes LinkedIn drafts in that voice with the sources attached, fact-checks every claim against them and puts the drafts in an approval inbox. Approve a draft and it takes your next free posting slot and is published once. **Nothing is published without your approval** unless you turn on auto-publish for a persona.

**For:** busy B2B professionals, founders and small teams who want to post regularly without hours of writing and without giving up control.

## 2. Status

| Area | State |
|---|---|
| AI writer, editor, previews, scheduler, analytics, LinkedIn sign-in and publishing | built and working |
| AI Autopilot (personas, research, drafts, approval, publishing) | built and tested in the local emulators with a mock AI; behind a feature flag |
| Launch hardening (rate limits, instance caps, edge redirects, error pages, security headers, password reset, email verification, ops page and alerts, CI) | built |
| Public website (home, login, register, legal) | redesigned December 2026, with real product screenshots |
| Reddit integration | code exists, **on hold** (API approval never obtained, so it is not offered) |
| Billing and payments | **not built** (credits exist internally; prices are placeholders) |
| Multiple workspaces per user | designed, **not built** (next feature) |
| Deployment, real-AI and real-LinkedIn test | **not done yet** |

## 3. Features

### Available now

- **Accounts:** email and password (with password reset and email verification), Google, or LinkedIn.
- **Content Studio:** write manually or generate with AI in a tone (professional, casual, storytelling, viral). "Rephrase my text" rewrites what you wrote keeping your meaning, with Undo. The writer produces a post for almost any topic and refuses only requests for keys or secrets, for code or other non-post output, and harmful requests. AI images (Vertex AI) or your own upload. A live LinkedIn preview including the "see more" fold.
- **Posts** (library) with search, filters and views; **Calendar** of scheduled posts; **Analytics** (views, likes, comments, shares per post).
- **Reliable publishing:** a job runs every 10 minutes and publishes due posts **exactly once**; temporary errors are retried up to 3 times; a post more than 3 hours late is marked **Missed** for you to decide instead of going out late; failed or missing posts can be republished.
- **Images:** stored in Firebase Storage with automatic smaller WebP versions (200, 400, 800 px).
- **Settings:** profile, preferences (theme, AI defaults, reduced motion), connections, help and contact. Light, dark and system themes.

### AI Autopilot

- **Personas** (up to 5): identity (role, audience, tone, language, custom instructions); research brief (topics, keywords, excluded topics, up to 20 RSS feeds, optional web search, article freshness 1–168 h, minimum 1–5 sources per post); publishing (posts per day, up to 5 posting windows, time zone, manual or automatic approval); AI and budget (model profile and a monthly credit limit); status active, paused or archived.
- **Company context:** upload `.md` or `.txt` files about your company; drafts may use them for statements about your own company, scoped to one persona or all.
- **A research run** has 7 steps, each its own background task so a crash retries only that step:

  | Step | What happens |
  |---|---|
  | 1 Discover | Reads the persona's RSS feeds plus an optional web search per topic |
  | 2 Filter | Keeps fresh, on-topic articles; drops excluded topics, duplicates and stories used or rejected in the last 30 days |
  | 3 Fetch | Downloads full articles through a secured fetcher that refuses private and internal addresses |
  | 4 Extract | The AI extracts claims, each with a supporting quote; a claim survives only if its quote really appears in the article |
  | 5 Generate | Groups related articles from different sites and writes a draft in the persona's voice |
  | 6 Verify | A rule-based check, then an AI check where every claim needs a verbatim source quote; each draft gets a quality score and failing drafts are dropped |
  | 7 Store | Saves drafts with their sources and fetch times and remembers what was used |

- **Approval inbox:** each draft shows its sources. Edit, reject (never suggested again), export to a normal draft, or **Approve & schedule** into the next free slot (unschedule later).
- **Automation, opt-in per persona:** automatic research starts about 90 minutes before each posting window and is skipped when 6 or more drafts wait, credits are low or the window has passed. Auto-publish is off by default, needs confirmation and schedules only drafts scoring at least 70/100, re-checking every rule at publish time.
- **Safety:** **Stop all** halts research and approvals (posts already scheduled stay queued until you unschedule them); pause a single persona; audit and run logs; stuck runs are recovered or failed automatically.
- **Try a demo:** sample drafts in a persona's voice without researching.
- **Credits and keys:** each workspace gets **200 free AI credits every month**, used first. When they run out, your **default Google Gemini key** (the first one you add; you can change it) pays instead, for Autopilot, Create Post text and Ask, or AI pauses until the credits refill. AI images always use credits. A persona can also pin one key or use credits only. Keys are kept in Google Secret Manager and shown only masked (OpenAI keys are coming soon). Settings has AI keys and a Credits & usage page; daily caps apply.

### Planned (not built)

1. **Multiple workspaces** per user (one per brand or product, up to 5, separate personas, drafts, calendar, analytics, keys and credits; trial credits once per user).
2. **Billing and payments** (paid credits).
3. **Posting as a LinkedIn Company Page** (needs LinkedIn's Community Management API approval).

### On hold

- **Reddit:** connect, publish (daily cap) and analytics are implemented but not offered. Other networks (X and others) are not supported and must never be presented as supported.

## 4. Main journeys

1. **New user:** home page → register → Overview dashboard.
2. **Manual post:** Content Studio → write or generate text and an image → preview → schedule → published to LinkedIn at that time → engagement in Analytics.
3. **Autopilot:** create a persona (voice, topics, feeds, windows, credit limit), optionally add company context → Run research now (or turn on automatic research) → review drafts and their sources → Approve & schedule → published once at the slot.
4. **Taking back control:** Stop all, pause a persona, unschedule a post, or switch auto-publish back to manual.

## 5. Pages

| Page | Path |
|---|---|
| Home, Login, Register, Forgot password, Contact, Privacy, Terms | `/`, `/login`, `/register`, `/forgot-password`, `/contact`, `/privacy`, `/terms` |
| Overview | `/dashboard` |
| Content Studio | `/create` |
| Posts | `/schedule` (tabs via `?tab=drafts\|scheduled\|published\|attention`) |
| Calendar | `/calendar` (`?date=yyyy-mm-dd`) |
| Analytics | `/analytics` |
| Autopilot (personas, Stop all, company context, approval inbox, research runs) | `/autopilot` |
| New or edit persona, Writing voices | `/autopilot/new`, `/autopilot/[personaId]`, `/autopilot/studio` |
| Settings | `/settings/profile`, `/preferences`, `/connections`, `/ai-keys`, `/credits`, `/billing` (UI only), `/contact` |
| Operations (admin accounts only) | `/admin/ops` |

Autopilot pages and navigation appear only with `NEXT_PUBLIC_AUTOPILOT_ENABLED=true`.

## 6. How it is built

```text
Browser: Next.js 16 (React 19, TanStack Query)
   │  Firebase SDK → Auth, Firestore (reads), Storage
   │  Callable and HTTP Cloud Functions, with the user's Firebase ID token
   ▼
Cloud Functions v2 (Node 22, TypeScript, functions/src)
   ├─ AI: Gemini (text), Vertex AI (images), OpenAI via the user's own key
   ├─ LinkedIn: OAuth sign-in and connection, publishing, analytics (Reddit: same, on hold)
   ├─ Publishing: scheduled publisher every 10 min, Publish now, retries, Missed posts
   ├─ Autopilot: personas, research pipeline (Cloud Tasks), dispatcher, approval and slots,
   │             company context, credits ledger
   ├─ Ops: admin summary, hourly alerts · Contact: form callable + sendQueuedMail (SMTP)
   └─ Images: Storage trigger → resized WebP
Firestore · Firebase Storage · Secret Manager (users' own API keys)
```

**Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), TanStack Query v5, react-hook-form + zod, next-themes, Recharts · Firebase (Auth, Firestore, Storage, Functions v2, Cloud Tasks, Cloud Scheduler) · Gemini, Vertex AI, OpenAI (optional) · sharp, nodemailer · Vitest and Playwright.

**Data, simplified:** `users/{uid}` (profile; `connections/linkedin` holds OAuth tokens that only the backend can read) · `posts/{id}` (owner-only; publishing state is written only by the backend) · `workspaces/{uid}/…` (everything Autopilot: personas, kill switch, drafts, research runs, AI connections, credit wallet and ledger, usage, company context, audit logs; today one workspace per user whose id is the user id). Clients only **read** Autopilot data; every write goes through a Cloud Function. Rules: `functions/firestore.rules`, `functions/storage.rules`.

**Repository:** `app/`, `components/`, `lib/`, `types/` (frontend) · `functions/` (backend: `src/`, `test/`, rules, indexes, `scripts/`) · `e2e/` (Playwright) · `docs/`.

## 7. Principles

- **LinkedIn only** for now; never show another network as connected or supported.
- **The human stays in control:** approval by default, auto-publish opt-in per persona and confirmed, Stop all always available.
- **No fabrication:** drafts rest on real cited sources, and the site and app show no invented metrics, testimonials or user counts.
- **Exactly-once publishing:** a post is never published twice; when the outcome is unclear the app asks the user instead of retrying.
- **Security:** tokens and API keys never reach the browser; the research fetcher blocks private and internal addresses and must never be loosened.
- **Spending limits:** a monthly credit limit per persona plus daily caps.
- **Calm tone:** clear and reassuring, not hype.

## 8. Run locally

```bash
npm install
cd functions && npm install && cd ..
```

1. Copy `.env.example` to `.env.local` and fill in the Firebase web config; set `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true` to run against the local emulators (no real keys needed). Backend keys go in `functions/.env.linkedloom` (see `functions/.env.example`; `functions/.env.local` only holds local overrides). Real env files are git-ignored.
2. Start the emulators with demo data, then the app:

```bash
cd functions
npm run emulators:fresh     # first time: empty emulators (terminal 1)
npm run seed                # terminal 2: creates demo@linkedloom.test / password123 and a snapshot
# from then on: npm run emulators   (starts from the snapshot)
cd .. && npm run dev        # http://localhost:3000
```

3. Checks (run tests from **PowerShell**, not Git Bash):

```bash
# functions/
npm run build && npm test          # unit tests
npm run lint
npm run test:rules                 # security rules (needs Java)
npm run test:e2e                   # emulator end-to-end tests, mock AI (~12 min)
# repo root
npm run typecheck && npm test      # types and web unit tests
npm run test:ui                    # Playwright UI and accessibility tests (dev server + emulators running)
npm run build
```

Environment variables, deployment and the release checklist: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## 9. Glossary

| Term | Meaning |
|---|---|
| Persona | A writing voice plus a research brief that Autopilot uses to find stories and write drafts |
| Research run | One pass of the 7-step pipeline for a persona |
| Draft (content item) | A post Autopilot wrote, waiting in the approval inbox |
| Posting window | A time range (for example 09:00–11:00) when a persona's posts may go out |
| Next free slot | The earliest open time in a persona's posting windows |
| Auto-publish | Opt-in mode where high-scoring drafts are scheduled without review |
| Stop all | The kill switch that halts all Autopilot research and approvals |
| Company context | Uploaded files about your company that drafts may use |
| Credits | The internal unit for AI usage |
| BYOK | Bring your own key: your own Gemini or OpenAI API key |
| Workspace | The container for Autopilot data; one per user today, several planned |
| Missed | A scheduled post more than 3 hours late; the user decides what to do |

## License

All rights reserved. Not licensed for use, copying or distribution.
