# LinkedLoom – Project Overview

> **Purpose of this file:** a self-contained description of the product, its features and its current state, written so that any person or AI assistant (ChatGPT, Claude, Gemini…) can understand the project **without access to the code**. Paste it into a chat as context.
>
> For the code map see [`AGENT.md`](AGENT.md); for deploying see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).
>
> Last updated: 2026-12-13.

---

## 1. What LinkedLoom is

LinkedLoom is a web app (SaaS) that helps professionals and founders keep a consistent presence on **LinkedIn**.

There are two ways to use it:

1. **Write it yourself, with AI help.** Write posts with an AI writer, preview them as they will appear on LinkedIn, schedule them on a calendar, and let LinkedLoom publish them at the right time. Engagement is tracked in an analytics dashboard.
2. **AI Autopilot (the main differentiator).** You define one or more *personas*, each a writing voice plus a research brief. Each persona then:
   - reads the sources you chose (RSS feeds, websites, optional web search);
   - finds relevant, fresh stories;
   - writes LinkedIn drafts in that voice, with the sources attached;
   - fact-checks every claim against those sources;
   - puts the drafts in an approval inbox.

   You approve a draft and it is scheduled into your next free posting slot and published once. **Nothing is published without your approval** unless you explicitly turn on auto-publish for a persona.

**Target users:** busy B2B professionals, founders and small teams who want to post regularly on LinkedIn without spending hours writing, and without giving up control over what goes out.

**Positioning (tagline on the site):** "LinkedIn posts that start with research, not a blank page."

**Ownership:** a private, proprietary project with a single owner/maintainer. It is not open source.

---

## 2. Current status

| Area | Status |
|---|---|
| Overall | **Pre-launch.** Built and tested locally; not yet live for customers. |
| AI writer, editor, previews, scheduler, analytics | Built and working |
| LinkedIn sign-in, connection and publishing | Built and working |
| AI Autopilot (personas → research → drafts → approval → publishing) | Built and fully tested in local emulators: 178 unit tests, 13 security-rule tests and 125 end-to-end tests pass. Behind a feature flag; **early access**. |
| Public website (home, login, register, legal) | Redesigned December 2026 (calm editorial design, teal accent, light and dark themes) |
| Reddit integration | **On hold.** Code exists (connect, publish, analytics), but Reddit API approval was never obtained, so it is not offered. |
| Billing / payments | **Not built.** A credit system exists internally; prices are placeholders. |
| Multiple workspaces per user | Designed, not built (next feature) |
| Production branch | `prod-v2` |

---

## 3. Features

### 3.1 Available now (core app)

- **Accounts.** Sign up and log in with email and password, Google, or LinkedIn.
- **Content Studio (post editor):**
  - write posts manually, or generate them with AI (Google Gemini) in a chosen tone (professional, casual, storytelling, viral);
  - "Rephrase my text" rewrites what you wrote, keeping your meaning, with an Undo. The AI writer writes a post for almost any topic (short, vague, questions, products it doesn't know); it refuses only requests for keys or secrets, requests for code or other non-post output, and harmful requests;
  - AI image generation (Google Vertex AI), or upload your own image;
  - a live preview of how the post will look on LinkedIn, including the "see more" fold;
  - save as a draft, schedule, or **Publish now**.
- **Content Library:** all posts, with search, filters, and grid or list views.
- **Calendar & Queue:** scheduled posts on a calendar.
- **Automatic publishing.** A background job runs every 10 minutes and publishes posts that are due:
  - each post is published **exactly once**, never twice;
  - temporary errors are retried up to 3 times;
  - a post more than 3 hours late is marked **Missed** for the user to decide, instead of being posted late;
  - the user can republish failed posts.
- **Analytics:** post counts and engagement (views, likes, comments, shares) per post and per platform.
- **Images:** stored in Firebase Storage; smaller WebP versions (200, 400 and 800 px) are generated automatically so pages load fast.
- **Settings:** profile, preferences (theme, AI defaults, reduced motion), connections (LinkedIn), and billing (UI placeholder only).
- **Themes:** light, dark and system.

### 3.2 AI Autopilot (early access)

**Personas.** Up to 5 per workspace. Each persona has:
- **Identity:** role, target audience, tone (professional, casual or technical), writing language, custom voice instructions.
- **Research brief:** topics, keywords, excluded topics, up to 20 RSS feeds, optional web search (Gemini with Google Search), how fresh articles must be (1–168 hours), and the minimum number of sources per post (1–5).
- **Publishing settings:** LinkedIn account, posts per day (1–10), up to 5 posting windows, time zone, approval mode (manual by default; automatic is opt-in).
- **AI and budget:** model profile (economy, balanced or quality) and a monthly credit limit.
- **Status:** active, paused or archived.

**Company context.** Upload `.md` or `.txt` files about your company (about us, brand voice, products). Drafts may use them for statements about your own company. Each file can be scoped to one persona or all, and switched off at any time.

**A research run** has 7 steps. Each step runs as a separate background task, so a crash or timeout retries only that step:

| Step | What happens |
|---|---|
| 1. Discover | Reads the persona's RSS feeds, plus an optional web search per topic. |
| 2. Filter | Keeps articles that are on-topic and fresh. Drops excluded topics. Merges the same story seen in several feeds. Skips stories already used or rejected in the last 30 days. |
| 3. Fetch | Downloads full articles through a secured fetcher that refuses private and internal network addresses. |
| 4. Extract | The AI extracts factual claims, each with a supporting quote. A claim survives only if its quote really appears in the article. |
| 5. Generate | Groups related articles from different sites and writes a LinkedIn draft in the persona's voice. |
| 6. Verify | Fact-checks each draft twice: a rule-based check, then an AI check in which every claim must be supported by a verbatim source quote. Each draft gets a quality score; failing drafts are dropped. |
| 7. Store | Saves drafts to the approval inbox with their sources and fetch times, and remembers what was used to avoid repeats. |

Runs can be started manually (**Run research now**), cancelled or retried. Each run records a log of what was read, skipped, drafted and rejected, and why.

**Approval inbox.** Each draft shows its sources. You can:
- **edit** it;
- **reject** it (it won't be suggested again);
- **export** it to a normal draft;
- **Approve & schedule** it, which puts it in the next free slot inside the persona's posting windows. You can unschedule it later.

**Automation (all opt-in, per persona):**
- **Automatic research** runs about 90 minutes before each posting window. It is skipped when 6 or more drafts are already waiting for review, when credits are low, or when the window has passed.
- **Auto-publish** is off by default and asks for confirmation before it's turned on. It schedules drafts scoring at least 70 out of 100 without review. All rules are re-checked at publish time.

**Safety controls:**
- **Stop all:** a kill switch that halts all Autopilot research and approvals.
- **Pause:** stops a single persona.
- **Audit and run logs.**
- **Cleanup jobs:** stuck runs are recovered or failed automatically, and unused credit reservations are released.

**Try a demo:** generates sample drafts in a persona's voice without researching, to preview the voice quickly.

**AI usage and credits:**
- Every AI call costs credits; each new workspace gets 200 free trial credits.
- Users can instead add their **own API key** (Google Gemini or OpenAI). Keys are stored in Google Cloud Secret Manager and only ever shown masked.
- A credits page shows usage this month, credit history and recent AI requests.
- There are daily usage caps per user and per workspace.

### 3.3 Planned (not built yet)

1. **Multiple workspaces per user** (next):
   - one workspace per brand or product, up to 5 per user, owner-only, archived rather than deleted;
   - separate personas, drafts, calendar, analytics, AI keys and credits per workspace;
   - trial credits granted once per user;
   - one shared LinkedIn login for now; per-workspace "post as company page" later, which needs LinkedIn Community Management API approval.
2. **Billing and payments (A6):** real pricing and paid credit purchases, plus production hardening.
3. **Later:** rate limiting on AI endpoints, server-side route protection, and the other launch hardening items in §8.

### 3.4 On hold

- **Reddit:** connect, publish (with a daily cap) and analytics are implemented but not offered, because Reddit API access was never approved.
- **Other networks:** X/Twitter and others are **not** supported and should not be presented as supported.

---

## 4. Main user journeys

1. **New user:** opens the home page → registers (email, Google or LinkedIn) → lands on the Overview dashboard.
2. **Manual post:** Content Studio → writes or generates text and an image → previews → schedules → the background publisher posts it to LinkedIn at that time → engagement shows in Analytics.
3. **Autopilot:**
   1. Autopilot → create a persona (voice, topics, feeds, posting windows, credit limit) → optionally add company context.
   2. Run research now (or turn on automatic research).
   3. Review drafts with their sources in the approval inbox → edit, reject, or Approve & schedule.
   4. The post is published to LinkedIn once at the scheduled slot.
4. **Taking back control:** Stop all (everything halts), pause a persona, unschedule a post, or switch auto-publish back to manual. Already scheduled posts are not affected by the mode change.

---

## 5. App pages

| Page | Path | Notes |
|---|---|---|
| Home (marketing) | `/` | Public. Hero, Autopilot lifecycle, how it works, feature grid, control/safety, FAQ. |
| Login / Register | `/login`, `/register` | Email, Google, LinkedIn |
| Privacy / Terms | `/privacy`, `/terms` | Public |
| Overview | `/dashboard` | KPIs, chart, recent posts |
| Content Studio | `/create` | Post editor with AI and preview |
| Content Library | `/schedule` | All posts |
| Calendar & Queue | `/calendar` | Scheduled posts |
| Analytics | `/analytics` | Engagement |
| Autopilot | `/autopilot` | Control room: personas, Stop all, company context, approval inbox, research runs |
| New / edit persona | `/autopilot/new`, `/autopilot/[personaId]` | Persona form |
| Persona Studio | `/autopilot/studio` | Voice profiles |
| AI keys | `/autopilot/ai` | Bring your own Gemini or OpenAI key |
| Credits | `/autopilot/credits` | Usage and credit history |
| Settings | `/settings/profile`, `/settings/preferences`, `/settings/connections`, `/settings/billing` | Billing is UI only |

All Autopilot pages and the Autopilot navigation item appear only when the feature flag `NEXT_PUBLIC_AUTOPILOT_ENABLED=true` is set.

---

## 6. How it is built

**Architecture:**

```text
Browser: Next.js 16 app (React 19, TanStack Query)
   │  Firebase SDK → Auth, Firestore (reads), Storage
   │  Callable / HTTP Cloud Functions (with the user's Firebase ID token)
   ▼
Firebase Cloud Functions v2 (Node 22, TypeScript)
   ├─ AI: Google Gemini (text) and Vertex AI (images); OpenAI optional via the user's own key
   ├─ LinkedIn: OAuth sign-in and connection, publishing, analytics
   ├─ Publishing: scheduled publisher (every 10 min), Publish now, retries, Missed posts
   ├─ Autopilot: personas, research pipeline (Cloud Tasks), scheduling dispatcher,
   │             approval and slots, company context, credits ledger
   └─ Images: Storage trigger → resized WebP versions
Firestore (database) · Firebase Storage (files) · Secret Manager (users' own API keys)
```

**Tech stack:**
- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix), TanStack Query v5, react-hook-form with zod, next-themes, Recharts, lucide-react icons.
- **Backend:** Firebase (Auth, Firestore, Storage, Cloud Functions v2, Cloud Tasks, Cloud Scheduler), Google Gemini, Vertex AI, OpenAI (optional), sharp.
- **Fonts and design:** Geist on public pages. The design system is in [`DESIGN.md`](DESIGN.md): calm, editorial, a single teal accent (`#357D72`), no neon or "AI hype" visuals.
- **Testing:** Vitest. Unit tests, Firestore security-rule tests, and end-to-end tests against the local Firebase emulators with a mocked AI.

**Data model, simplified:**
- `users/{uid}`: profile.
  - `connections/linkedin`: OAuth tokens; only the backend can read them.
- `posts/{id}`: posts. Owner-only. Publishing state is set only by the backend.
- `workspaces/{uid}/…`: everything Autopilot. Today one workspace per user, whose id equals the user id. Contains:
  - personas, settings (kill switch);
  - drafts (`contentItems`), research runs (`workflowRuns`), research memory;
  - AI connections, credit wallet, ledger and reservations, usage records;
  - company context files, audit logs.
- Clients may only **read** Autopilot data; every write goes through a Cloud Function.

**Repository layout:**
- `/`: the Next.js frontend (`app/`, `components/`, `lib/`, `types/`).
- `/functions/`: the Firebase backend (`src/`, tests in `test/`, security rules, indexes).
- `docs/`: maintainer documentation.

---

## 7. Product principles and constraints

- **LinkedIn only** for now. Never show other networks as connected or supported.
- **The human stays in control.** Approval is the default. Auto-publish is opt-in per persona and must be confirmed. "Stop all" is always available.
- **No fabrication.** Drafts must be backed by real, cited sources. The website and app show no invented metrics, testimonials or user counts.
- **Exactly-once publishing.** A post is never published twice.
- **Security:**
  - OAuth tokens and API keys never reach the browser;
  - the web fetcher used by research blocks private and internal addresses, and must never be loosened.
- **Spending limits:** every persona has a monthly credit limit, and there are daily caps.
- **Tone of the product:** calm, clear and reassuring, not hype.

---

## 8. Known gaps before launch

- Production deploy pending: rules, indexes, functions and frontend have not been deployed with Autopilot yet.
- Never run against real AI, real feeds or a real LinkedIn post; everything is tested with a mock AI in the emulators.
- AI prices in the backend are placeholders. Billing isn't built.
- Placeholder support email; `NEXT_PUBLIC_CONTACT_EMAIL` must be set for the legal pages.
- LinkedIn access tokens expire after about 60 days and LinkedIn offers no refresh: the app warns 7 days ahead and users reconnect.
- No Firebase App Check yet (needs a reCAPTCHA key registered in the console).
- Already in place: edge redirects (`proxy.ts`), error pages, security headers/CSP, instance caps, per-user rate limits, password reset, email verification, an owner-only operations page (`/admin/ops`) with email alerts, and CI.

---

## 9. Glossary

| Term | Meaning |
|---|---|
| Persona | A writing voice plus research brief that Autopilot uses to find stories and write drafts |
| Research run | One pass of the 7-step pipeline for a persona |
| Draft / content item | A post Autopilot wrote, waiting in the approval inbox |
| Approval inbox | Where drafts are reviewed (edit, reject, approve) |
| Posting window | A time range (e.g. 09:00–11:00) when a persona's posts may go out |
| Next free slot | The earliest open time in a persona's posting windows |
| Auto-publish | Opt-in mode where high-scoring drafts are scheduled without review |
| Stop all / kill switch | Halts all Autopilot activity in the workspace |
| Company context | Uploaded files about your company that drafts may use |
| Credits | Internal unit for AI usage; 200 free to start |
| BYOK | "Bring your own key": using your own Gemini or OpenAI API key |
| Workspace | The container for Autopilot data; one per user today, several per user planned |
| Missed | A scheduled post more than 3 hours late; the user decides what to do |
