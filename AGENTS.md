# AGENTS.md — LinkedLoom (instructions for coding agents)

Private SaaS: Next.js 16 + Firebase. Product overview: [`README.md`](README.md). Status, what's missing before launch, next builds, decisions and gotchas: [`docs/HANDOFF.md`](docs/HANDOFF.md) (**read it before starting work**). Deploy, env vars, emulators and tests: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). UI, public pages and accessibility rules: [`docs/DESIGN.md`](docs/DESIGN.md).

## Rules

1. **Never run `git commit`, `git push`, or create/switch branches** unless the owner asks in that moment. Stage with `git add` by explicit path. Read-only git commands are fine. Never push, force-push or rewrite history.
2. **No AI attribution lines** (no "Co-Authored-By: …", no "Generated with") in commits, PRs or any other output. Commit messages are plain and short.
3. **Graph-first navigation**: for "where does X live / what calls Y" questions, check `graphify-out/graph.json` first (`graphify query|explain|path`), then verify in the live code before editing (the graph is gitignored and may be stale).
4. **Scope guardrails:** Autopilot is **LinkedIn-only**, manual approval by default (auto-publish is opt-in per persona, off by default); **Reddit is on hold**; never loosen `functions/src/autopilot/research/safe-fetch.ts` (SSRF guard); keep heavy SDKs lazy-loaded in `functions/` (`require()` inside functions; eager imports broke function discovery).
5. **Shared checkout:** another agent may be working in the same repo. Before editing a file run `git status --short -- <file>`; don't touch files with uncommitted changes you didn't make, never `git stash`, `checkout` or `restore`, and never stop processes (emulators, dev servers) you didn't start.
6. **Windows/PowerShell:** run vitest and the test scripts from PowerShell, not Git Bash. In PowerShell `+` binds looser than `,`, so wrap string concatenations in parentheses when building arrays of replacement pairs. Prefer the editor tools for multi-line edits.
7. Never print or store secret values from `.env` files; list key names only. Treat the owner's email and project details as private.

## Stack

Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind v4, shadcn/ui (Radix), TanStack Query v5, react-hook-form + zod, next-themes, Recharts, lucide-react. Backend: Firebase Auth, Firestore, Storage, Cloud Functions v2 (Node 22), Cloud Tasks, Cloud Scheduler, Secret Manager; Gemini (text), Vertex AI (images), OpenAI (users' own keys). Firebase project `linkedloom`. Tests: Vitest (web and functions), Playwright + axe (`e2e/`).

## Frontend map

- **Routes** (`app/`): `(auth)` login, register, forgot-password · `(legal)` privacy, terms · `contact`, `linkedin/callback`, `integrations/linkedin/callback` · `(dashboard)` dashboard, create, schedule (Posts), calendar, analytics, autopilot (`/`, `new`, `[personaId]`, `studio`; `drafts` and `runs` redirect to sections of `/autopilot`, `ai` and `credits` redirect to Settings), settings (`profile`, `preferences`, `connections`, `ai-keys`, `credits`, `billing`, `contact`), `admin/ops`, `integrations/reddit/callback` · `error.tsx`, `global-error.tsx`, `not-found.tsx`. Each client page has a small `layout.tsx` beside it that sets its title.
- **`proxy.ts`** (Next 16's middleware): edge redirects from a hint cookie (`lib/auth/route-guard.ts`). Real protection is the client guard in `AuthProvider`, the Firestore rules and the functions.
- **Providers** (`components/providers/`): `AuthProvider` (Firebase `onAuthStateChanged` + a live `users/{uid}` snapshot; redirects to `/login`; renders children only after loading; intentionally **not** on TanStack Query), `QueryProvider` (also mounts `SessionCookieSync`), `ThemeProvider`.
- **Components** (`components/`): `features/{autopilot,analytics,dashboard,editor,integrations,publishing,scheduler}` · `landing/` (public home, `mockups/`) · `auth/`, `account/` (verify-email and LinkedIn-expiry notices), `contact/`, `errors/`, `legal/` · `layout/` (`Shell`, `Sidebar`, `SkipLink`, `RouteFocus`) · `shared/` · `ui/` (shadcn; `smart-image.tsx` for Storage images).
- **Data layer** (`lib/`): `firebase.ts` (SDK init; emulator wiring when `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true`) · `firebase/*` (Firestore reads, callable wrappers per area, `functions.ts` = the enum of callable names) re-exported through `api.firebaseService` in `lib/api.ts` · `query/hooks/use-*.ts` (TanStack hooks; keys only from `query/query-keys.ts`) · `schemas/` (zod; `persona.ts` mirrors the backend limits) · `posts/` (status, counts, editor rules, labels) · `autopilot/review.ts` (inbox buckets) · `calendar/dates.ts` (day keys `yyyy-mm-dd`, never `new Date("yyyy-mm-dd")`) · `navigation.ts` (names for sidebar, mobile nav, breadcrumbs) · `marketing.ts` (public copy) · `preferences.ts` · `routes.ts` · `toast.tsx`. Types in `types/`.

## Backend map (`functions/src/`)

`index.ts` exports everything (first import is `global-options.ts`: instance caps).

- **Editor AI:** `ai.ts` (`generatePost`, `generateImage`, `enhanceImagePrompt`) with prompts and validation in `editor/{post-prompt,image-prompt}.ts`.
- **`ai-core/`:** provider abstraction (`providers/{gemini,openai,mock}.ts`), `execute.ts` (`runAI`, `runAIStructured`, `runAIGrounded`, `runAITools`: key resolution, credit reserve/settle, metering), `billing-source.ts` (who pays for an AI call: credits first, then the workspace's default key, else stop), `discovery-engine.ts` (optional Google Discovery Engine: search, rank, check grounding; every call returns `null` on any problem), `fence.ts` (escape untrusted text), `pricing.ts` and `registry.ts` (**placeholders**), `secret-store.ts`, `connections*.ts` (BYOK), `usage.ts` (daily caps), `redact.ts`.
- **`autopilot/`:** `personas.ts`, `schema.ts`, `limits.ts`, `workspace.ts` (`ensureWorkspace`, `writeAudit`), `demo.ts`, `test-generate.ts`; `research/` (7-step pipeline, `steps.ts` Cloud Tasks worker, `start.ts`, `run.ts` callables, `reaper.ts`, `safe-fetch.ts`, prompts, verify…); `scheduling/` (`next-run.ts`, `schedule-index.ts`, `dispatcher.ts`); `approval/` (`slots.ts`, `approve.ts`); `context/` (company context files).
- **Ask LinkedLoom:** `ask-linkedloom/` (`turn.ts` = `askLinkedLoom` + `confirmAskLinkedLoomAction`; `assistant.ts` tool loop and confirm; `tools/registry.ts` tiered tools; `tools/deps.ts` real data access; `sessions.ts` conversations and the one-shot confirmation; `faq.ts` and the original guided flow stay as the no-key fallback). `posts/service.ts` = server-side post helpers that mirror the client rules. Tools never take a uid from the model; confirm-first actions run only from the confirm callable. Details: [`docs/HANDOFF.md` §3.8](docs/HANDOFF.md).
- **`publishing/`:** `publish-post.ts` (claim, lease, per-platform results, retries, reconciliation, `runPublishSweep`), `errors.ts`, `publishers.ts` (LinkedIn and Reddit adapters), `callables.ts`; `scheduler.ts` runs the sweep every 10 minutes.
- **`billing/`** (credit ledger, grants, sweeper, monthly free-credit refill) · **`ops/`** (`getOpsSummary`, hourly `opsAlerts`) · **`contact/`** (form callable, `sendQueuedMail`) · **`linkedin.ts`**, `linkedin-identity.ts`, `linkedin-status.ts`, `reddit.ts` (HTTP endpoints; verify the ID token with `shared/http-auth.ts`) · `images.ts` (Storage trigger → WebP variants) · `shared/{callable,rate-limit,http-auth}.ts`.
- Tests: `functions/test/` (`*.unit.test.ts` and others in `npm test`; `*.e2e.test.ts` and `*.process.test.ts` need the emulators; `rules.test.ts`; helpers in `test/helpers/fixtures.ts`).

## Firestore and security

- `users/{uid}` (owner only) with `connections/{provider}` (OAuth tokens: **no client access**) · `posts/{id}` (owner by `user_id`; clients may only write `DRAFT`/`SCHEDULED` and never server fields) · `workspaces/{uid}/…` (Autopilot data and `askSessions`, clients **read** only, every write through a callable) · server-only top-level collections (`researchSchedule`, `rateLimits`, `oauthStates`, `linkedinIdentities`, `contactMessages`, `mail`, `system/*`, …). The full list is in [`docs/HANDOFF.md` §3.7](docs/HANDOFF.md). Rules: `functions/firestore.rules`, `storage.rules`; indexes: `functions/firestore.indexes.json`.
- **Callable pattern:** `requireUid(request)` → `enforceRateLimit(uid, bucket)` → `parse(zodSchema, request.data)` (strict schemas) → `ensureWorkspace(uid)` → work → `writeAudit`. Fence untrusted text with `escapeBlockText` before it goes into a prompt.

## Conventions

- **Adding a feature:** types → Firestore or callable wrapper in `lib/firebase/<area>.ts` (add the callable name to `lib/firebase/functions.ts`) → TanStack hook with a key from `query-keys.ts` → component in `components/features/<area>/` → page under `app/(dashboard)/…` with its `layout.tsx` title.
- **Calling functions:** `httpsCallable(functions, FirebaseFunctions.X)` for callables; HTTP endpoints (`NEXT_PUBLIC_API_URL`) send `Authorization: Bearer <ID token>`, never a user id in the body.
- **UI:** `cn()` from `lib/utils` for class merging; toasts only through `successToast`/`dangerToast` (`lib/toast.tsx`); `SmartImage` for Firebase Storage URLs; editing a post opens `/create` through `localStorage["draft_post"]` (`lib/posts/open-in-editor.ts`).
- **Accessibility and design rules** (one `<h1>` in `<main id="main">`, per-route titles, focus handling, locators by role/label/text, colour contrast, what public pages may claim): [`docs/DESIGN.md`](docs/DESIGN.md). Keep accessible names stable when changing copy: the Playwright tests depend on them.
- **Environment:** every key is documented in [`.env.example`](.env.example) and [`functions/.env.example`](functions/.env.example). `NEXT_PUBLIC_*` values are public.
- When you change behaviour the docs describe (routes, env vars, commands, collections), update the matching doc in the same change.

## Verify your work

```bash
# functions/ (PowerShell)
npm run build && npm test          # unit tests
npm run lint                       # ESLint 9 flat config
npm run test:rules                 # security rules (needs Java)
npm run test:e2e                   # emulator end-to-end tests, mock AI (~12 min)
# repo root
npm run typecheck && npm test      # types and web unit tests
npm run build
```

On Windows a leftover Firestore emulator (`java` on port 8080) can block the next run: stop only the one your run started. More gotchas: [`docs/HANDOFF.md` §8](docs/HANDOFF.md).
