# LinkedLoom: design, public pages and accessibility

The design system for the app and the public pages, the rules for what the public pages may claim, and how accessibility is built and tested. Product status is in [`HANDOFF.md`](HANDOFF.md); the code map is in [`AGENTS.md`](../AGENTS.md).

## 1. Principles

- A calm, editorial operations console: clear, quiet and trustworthy, not a chatbot with a calendar attached. Avoid sci-fi and neon.
- The core flow is **Discover → Verify → Draft → Review → Queue → Publish → Learn**. Research and publishing run on separate schedules. Approval is the default; autonomous publishing needs explicit opt-in. A pause or stop switch and a visible activity log are always reachable.
- Keep **autopilot system state** apart from **individual post state**: draft, pending approval, scheduled, published, failed and paused are different things.
- Never imply a planned feature is built, never invent metrics, sources, posts or platform connections, and never show a platform as connected until it is authorised.

## 2. Colour

One cool-zinc neutral family and **one chromatic accent**. Status colours are for meaning only. Dark mode uses near-black neutral surfaces with the brand green only as the accent (a green-tinted dark mode was tried and rejected). The authoritative values are the tokens in `app/globals.css` (`:root`, `.dark`, `.dashboard-theme`, `.brand-surface`). The official logo and icon files are mapped in [`BRAND_ASSETS.md`](BRAND_ASSETS.md).

| Token | Light | Dark | Use |
|---|---|---|---|
| Canvas | `#F7F8FA` | `#0B0B0C` | page background |
| Surface | `#FFFFFF` | `#131314` | panels, dialogs, sheets |
| Ink | `#20242B` | `#EDEDEE` | headings and body |
| Muted ink | `#67717C` (`#5F6A74` on public pages, to pass AA on the canvas and teal wash) | `#9A9AA0` (`#A0A0A6` on public pages) | secondary text |
| Border | `#E2E6EA` | `#2A2A2D` | 1 px separators, inputs |
| **Loom Teal** | `#357D72` | same | the only accent: primary actions, active navigation, focus |
| Teal ink | `#2B6A60` | `#8FCABD` | teal text (public pages: `--teal-ink`) |
| Teal wash | `#E8F3F0` | `#131F1C` | selected and accent-tinted surfaces |

- Status: text + icon + a subtle tint, never colour alone. Pending approval is neutral and attention-worthy, published is successful, failed shows a recovery, paused looks inactive.
- Never use purple or electric blue, neon, glossy gradients, gradient headline text or pure black.
- Contrast: teal text at `#357D72` fails on its own tint and on near-black. On light tints use `text-[#2b6a60]`. In dark mode `.text-primary` and `text-[#2b6a60]` are remapped to `#79bdad` inside `.dashboard-theme`, so never put them on a white or `bg-primary-foreground` chip (use a fixed hex such as `text-[#1f4f47]`). Use `text-muted-foreground`, not grey hex codes or opacity variants.

## 3. Typography and layout

- **Public pages** (`.brand-surface` in `app/globals.css`): Geist for headings and UI at weight 600–700 with `-0.025em` tracking on headings, Geist Mono for timestamps and metadata. **The signed-in app** loads Inter through `--font-sans`. Body copy up to 65ch; readable interactive labels at least 14 px; tabular numerals for metrics and quotas.
- 8 px spacing rhythm with 4 px refinements. Radii: controls 10–12 px, panels 14–16 px, featured surfaces 18–20 px. 1 px borders and soft shadows that match the background. Control height 40–44 px on desktop, at least 44 px on mobile.
- Desktop: a persistent left sidebar of 232–256 px, content up to 1440 px, 24–32 px gutters. Mobile (under 768 px): one column, 16 px gutters, bottom navigation, sheets for filters and actions. Mobile is a designed view, not a shrunken desktop. No horizontal overflow from 320 px to 1920 px.
- Names come from `lib/navigation.ts` (sidebar, mobile nav, breadcrumbs): Overview, Content Studio, Posts, Calendar, Autopilot, Analytics, Settings (Profile, Preferences, Connections, Billing, Help & contact). Public copy lives in `lib/marketing.ts`.

## 4. Components and states

- **Primary button:** teal fill, white text, 44 px minimum, one per decision region. Secondary: neutral surface with a 1 px border. Tertiary: text or ghost.
- **Inputs:** visible labels above the field, helper text beneath, inline errors below, a muted-teal focus ring; never a placeholder as a label.
- **Status chips:** icon plus text with clear wording (`Awaiting approval`, `Scheduled`, `Failed`, `Paused`).
- **Rows over cards** for operational data; featured panels get a soft shadow and a subtle border.
- **Loading** mimics the real rows and panels. **Empty** states say what is missing and offer one next action. **Errors** explain the failure, offer a recovery and keep the user's work (disconnected account, expired OAuth, failed publish, quota reached, missing AI key, offline).
- **Long lists** use `components/ui/pagination.tsx` (`usePagination` + `<Pagination>`, maths in `lib/pagination.ts`): a navigation landmark named "<list> pages", Previous/Next, numbered buttons with `aria-current="page"`, and a polite "Showing 1–10 of 57" summary; nothing renders when one page is enough. Used for Recent AI requests on the credits page.
- **Unsaved work in Content Studio:** leaving with changes that were never saved (a link or sidebar item, the Back button, closing the tab) asks first with a dialog titled "You have unsaved changes": **Keep editing** (default focus), **Discard changes**, and **Save draft** / **Save changes** (hidden when there is no text to save). Rules in `lib/posts/unsaved.ts`, hook `lib/use-unsaved-changes-guard.ts`; the tab-close prompt is the browser's own. A new post with no text and no image never asks.
- **Confirmations** for high-impact actions (enabling auto-publish, disconnecting, deleting) state the consequences.
- **Activity and AI panels** show truthful timestamps, retries and failures; never fake progress or expose invented reasoning.
- **Motion:** 140–220 ms ease-out for interactions, 220–320 ms for panels; animate opacity and transform only; perpetual motion only for work that is really running; everything nonessential is removed under `prefers-reduced-motion`.
- **Microcopy:** calm and specific. Prefer "Research complete. 4 drafts ready to review." to hype. Use explicit controls ("Pause autopilot", "Reconnect LinkedIn", "Retry publishing"). Buttons match the app ("Approve & schedule", "Reject").
- **Never:** emojis as UI icons, custom cursors, bouncing arrows, decorative perpetual animation, three-identical-card feature rows, a centred marketing hero inside the signed-in app, a giant chatbot replacing navigation, fabricated figures, and vague words such as "Elevate", "Unleash", "Next-gen", "Seamless", "Dominate".

## 5. Public pages (home, login, register, legal)

Code: `components/landing/` (sections, `mockups/`, `SiteHeader`, `SiteFooter`), `components/auth/AuthParts.tsx`, `app/(auth)/layout.tsx`, `components/legal/LegalPage.tsx`, the `.brand-surface` scope in `app/globals.css`. Re-read this section whenever those pages change.

**Product truth: never claim more than this.**

- *Available now:* AI post writer with tones and a rephrase mode, live LinkedIn preview, a calendar and scheduler that publishes automatically, analytics, AI images.
- *Early access, AI Autopilot:* personas research the RSS feeds and websites you choose (plus optional web search); sources are checked for freshness and minimum count and near-duplicates are dropped; sourced drafts land in an approval inbox; "Approve & schedule" puts a draft in the next free slot and publishes it to LinkedIn exactly once; auto-publish is opt-in per persona, off by default and confirmed; controls are a stop-everything switch, per-persona pause, run logs and a monthly credit limit per persona; it runs on Gemini by default or on your own Gemini or OpenAI key.
- *Never imply:* any platform other than LinkedIn is supported; user counts, ratings, logos, testimonials or growth figures (until real ones exist).

**Audience and goal.** Busy B2B professionals who want a consistent LinkedIn presence without giving up control. Primary action **Start free** (`/register`), secondary **See how it works**.

**Structure.** *Home:* sticky header, asymmetric hero with an approval-inbox mockup, six-step Autopilot lifecycle strip, three alternating "How Autopilot works" blocks (persona, sourced drafts, scheduling), "Available today" grid, "You stay in control" list, FAQ, closing call to action, footer. *Auth:* split layout with the form on the left and, on desktop only, a teal-wash panel with a compact draft example. *Legal:* the shared header and footer around one readable column.

**Media.** The three "How Autopilot works" blocks show real screenshots and a short approve clip of the app with example data, captured by `npm run capture:landing` into `public/landing/` (light and dark). Anything illustrative is labelled **Example**. Re-capture after visible UI changes.

**Behaviour.** Reveal on scroll (opacity and translate, about 320 ms) and one lifecycle highlight loop, both off under `prefers-reduced-motion`. The home page is a Server Component and pre-renders statically; client components only for the header, mobile menu, scroll reveal and the video.

**Review criteria.** Can a visitor tell within 5 seconds what LinkedLoom does? Is it obvious they stay in control? Is every claim true today or labelled Early access? Does it look crafted rather than templated? Does it feel like the product behind the login?

## 6. Accessibility

**Target:** WCAG 2.2 AA with the WAI-ARIA Authoring Practices for widgets. A passing axe scan is not a conformance claim; the manual screen-reader checks below are what confirm it.

**How it is tested**

| What | How | Where |
|---|---|---|
| Keyboard flows, focus, dialogs, route changes | Playwright (headless Chromium), keyboard only, role/label/text locators | `e2e/*.spec.ts` |
| Automated rules (WCAG 2.x A/AA) | axe-core via `@axe-core/playwright`, routes and open states, light and dark | `e2e/a11y.spec.ts` |
| Browser-agent journeys | Playwright using only the accessibility tree and visible text | `e2e/journeys.spec.ts` |
| Screen readers | Manual: NVDA + Chrome or Firefox on Windows, VoiceOver + Safari on macOS | script below |

```bash
cd functions && npm run emulators     # terminal 1 (auth, firestore, functions, storage)
npm run dev                           # terminal 2 (NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true in .env.local)
npm run test:ui                       # terminal 3: all Playwright specs (light theme, desktop)
npm run test:ui -- --project=chromium-dark --project=narrow
npm run test:a11y                     # axe on every route
```

Each test signs up its own throwaway Auth-emulator user and seeds its own data through the emulator REST APIs (`e2e/support/emulator.ts`), so nothing touches the cloud project or the demo account. Specs skip themselves when the emulators aren't running. `e2e/audit.spec.ts` (`@audit`) is a manual baseline dump excluded from normal runs. Locators use roles, labels and visible text only: that is the browser-agent contract, so keep names stable when changing UI copy.

**Conventions every page follows**

- One `<h1>` inside `<main id="main" tabIndex={-1}>`; a per-route title from a small `layout.tsx` next to client pages, using the template `%s | LinkedLoom`. Pages outside the shell layouts (error pages) render their own `main#main`.
- `components/layout/SkipLink.tsx` and `RouteFocus.tsx` (focus moves to `main h1` after navigation); `components/ui/focus-return.ts` makes Dialog, AlertDialog and Sheet return focus to the opener.
- Form errors: a `FormAlert` (`components/auth/AuthParts.tsx`, focused when it appears, `role="alert"` for errors, `role="status"` for confirmations) plus field errors through `FormControl`/`FormMessage` (`aria-invalid`, `aria-describedby`); autocomplete attributes kept for password managers.
- A notice that closes must move focus to the page heading first (see `AccountNotices.tsx`).
- Charts get a text summary and a data table (`components/shared/ChartDataTable.tsx`; `accessibilityLayer={false}` on Recharts). Per-row actions are named with `lib/posts/labels.ts` (`postLabel`).
- No custom keyboard shortcuts: Tab, Shift+Tab, Enter, Space, Escape and the arrow keys inside menus, tabs and the calendar grid.

**Starter Helper:** the Overview guide points to Create post, Posts, Calendar and, when enabled, Autopilot without activating those controls. Autopilot has a separate detailed page tour on early visits and a Start guide replay button. It uses a modal card with keyboard focus inside; Help & contact offers Start guide for replay. Onboarding progress stays in versioned, user-scoped browser storage.

**Ask LinkedLoom panel** (`components/features/ask-linkedloom/`): a right-hand dialog titled "Ask LinkedLoom", opened from the floating button; Escape or Close returns focus to the button. The composer is a labelled textbox (Enter sends, Shift+Enter adds a line) and replies are announced through a polite live region. Anything that publishes or is hard to undo shows an inline card (a group named by its title) that states the consequence, moves focus to **Confirm**, and offers **Cancel**; after either, focus returns to the composer. A new message replaces a card that is still waiting. Replies stay plain and calm: no hype, no emojis, links only to our own pages. Covered by `e2e/ask-linkedloom.spec.ts` (keyboard, focus, axe in light and dark).

**Deep links** agents and people can use: `/schedule?tab=drafts|scheduled|published|attention`, `/calendar?date=YYYY-MM-DD`, `/create?date=YYYY-MM-DD`, `/autopilot?review=<draftId>`, `/autopilot?inbox=pending|samples|scheduled|published|rejected`, `/settings/contact?topic=account-deletion`.

**Where it stands** (axe passes on every route in light and dark, last run 2026-12-13; screen-reader checks have not been run by a person yet)

| Verified by scripted keyboard and browser-agent flows | Only axe so far |
|---|---|
| Signed-in shell (titles, skip link, focus on navigation, `aria-current`, reflow at 320 px, the drawer at narrow width), Overview, Content Studio, Posts, Calendar, Autopilot inbox and review, runs, persona cards and Stop all, Help & contact | home, privacy, terms, login, register, forgot-password, 404, account notices, analytics, persona form, writing voices, AI keys, credits, settings pages |

Not yet checked at all: `/admin/ops`, a new user with the Autopilot flag off, scripted flows for auto-publish, delete persona and company context, and the add-key flow (it needs a real provider key).

**Manual screen-reader script** (about 20 minutes per reader; sign in with a seeded emulator user or the demo account; record ✅ / ⚠️ with a note / ❌)

1. **Page identity:** open each sidebar link; the announced title and h1 match ("Posts | LinkedLoom", then "Posts") and focus lands on the heading.
2. **Landmarks:** one main, a named primary navigation and a breadcrumb.
3. **Skip link:** reload and press Tab once; "Skip to main content" is announced; after Enter, the next Tab stays inside main.
4. **Posts:** search "standups" and hear the result count without focus moving; arrow across the status tabs; open "Post actions for …", choose Unschedule, and focus returns to the menu button.
5. **Calendar:** Tab into the date grid and hear the instructions; arrow to a day with posts (the name includes the count); Enter reads the queue.
6. **Autopilot review:** open a draft; the persona, the "Sources and supporting quotes" heading and each source link are announced; approve it and hear the scheduled time once with focus back on the inbox.
7. **Voice sample:** announced as a voice sample, with no Approve action.
8. **Content Studio:** Post text is the first field after the heading; "Write with AI" announces expanded or collapsed; the preview's Like/Comment/Share are not reachable.
9. **Dialogs:** open Schedule and hear its name and the time zone; Escape returns focus to the opener.
10. **Errors:** submit Help & contact empty; the first invalid field is focused and its error is read.
11. **AI keys:** no full key is ever read out, only "key ending in …".
