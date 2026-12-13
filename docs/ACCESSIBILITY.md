# Accessibility, keyboard and browser-agent support

Target: WCAG 2.2 AA, with WAI-ARIA Authoring Practices for widgets. A passing axe scan is **not** a conformance claim; manual screen-reader checks below are what confirm it.

## How it's tested

| What | How | Where |
|---|---|---|
| Keyboard flows, focus, dialogs, route changes | Playwright (headless Chromium), keyboard only, role/label/text locators | `e2e/*.spec.ts` |
| Automated rules (WCAG 2.x A/AA) | axe-core via `@axe-core/playwright` on routes and open states | `e2e/a11y.spec.ts` |
| Browser-agent journeys | Playwright using only the rendered accessibility tree / visible text | `e2e/journeys.spec.ts` |
| Screen readers | Manual: NVDA + Chrome/Firefox on Windows, VoiceOver + Safari on macOS | script below |

Run locally (dev server + emulators):

```bash
cd functions && npm run emulators        # terminal 1 (auth, firestore, functions, storage)
npm run dev                              # terminal 2 (NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true in .env.local)
npm run test:ui                          # terminal 3: all Playwright specs (light theme, desktop)
npm run test:ui -- --project=chromium-dark --project=narrow   # dark theme and narrow viewport
```

Each test signs up its own throwaway user in the Auth emulator and seeds its own data (posts, personas, a researched draft with sources, a voice sample, research runs, a fake LinkedIn connection). Nothing touches the cloud project or the demo account.

## Deep links agents and people can use

| Link | Opens |
|---|---|
| `/schedule?tab=drafts\|scheduled\|published\|attention` | Posts, on that status tab |
| `/calendar?date=YYYY-MM-DD` | Calendar with that day selected |
| `/create?date=YYYY-MM-DD` | Content Studio with that day prefilled for scheduling |
| `/autopilot?review=<draftId>` | Autopilot inbox with that draft open for review |
| `/autopilot?inbox=pending\|samples\|scheduled\|published\|rejected` | Autopilot inbox on that tab |
| `/settings/contact?topic=account-deletion` | Help & contact with the topic preset |

## Keyboard shortcuts

LinkedLoom defines no custom keyboard shortcuts. Everything uses standard keys: Tab / Shift+Tab, Enter / Space, Escape to close dialogs and menus, and arrow keys inside menus, tabs and the calendar date grid.

## Route checklist

Legend: ✅ verified · ⚠️ partly / with notes · ❌ fails · ⏳ not yet verified (manual screen-reader checks are ⏳ until run by a person).

Keyboard = automated keyboard-only Playwright flow in headless Chromium. Browser agent = the flow completes using only roles, names and visible text. Screen-reader columns stay ⏳ until someone runs the manual script below. Every route listed also passes axe (WCAG 2.x A/AA rules) in light and dark themes, last run 2026-12-13.

| Route / state | Keyboard | Browser agent | NVDA + Chrome | VoiceOver + Safari | Notes |
|---|---|---|---|---|---|
| `/` home, FAQ | ⚠️ | ⚠️ | ⏳ | ⏳ | axe only; skip link and FAQ disclosures not separately scripted |
| `/contact` | ✅ | ✅ | ⏳ | ⏳ | failed send shown in an alert next to the form; invalid form focuses the first problem (tested on Help & contact, same form) |
| `/login`, `/register` | ⚠️ | ⚠️ | ⏳ | ⏳ | axe clean after the auth rework; sign-in is used by every test; error-state focus (`FormAlert`) not scripted yet |
| `/forgot-password` | ⚠️ | ⏳ | ⏳ | ⏳ | axe only |
| 404 page | ⚠️ | n/a | ⏳ | ⏳ | axe only |
| Account notices (verify email, LinkedIn expiry) | ⚠️ | ✅ | ⏳ | ⏳ | named region above every app page, axe clean; "Not now" removes the notice and keyboard focus currently drops to the page body (reported, to fix) |
| `/privacy`, `/terms` | ⚠️ | n/a | ⏳ | ⏳ | axe only (static text) |
| Signed-in shell (all app routes) | ✅ | ✅ | ⏳ | ⏳ | own title per route, skip link, focus moves to the new h1 on navigation, `aria-current`, no invisible tab stops, Escape restores focus from menus and confirmations, reflow at 320 px |
| Shell at narrow width | ✅ | ✅ | ⏳ | ⏳ | drawer opens, traps focus, closes with Escape, returns focus |
| `/dashboard` Overview | ✅ | ✅ | ⏳ | ⏳ | the next scheduled post can be found from Overview; chart has a summary plus a "Show the numbers" table |
| `/create` Content Studio | ✅ | ✅ | ⏳ | ⏳ | Post text comes first; AI is an optional disclosure with arrow-key modes; image add/remove by keyboard; schedule shows the time zone; Publish now confirms; preview controls are inert |
| `/schedule` Posts | ✅ | ✅ | ⏳ | ⏳ | search announces its count; APG tabs; named row menus; unschedule and reschedule by keyboard; a missing LinkedIn connection is explained |
| `/calendar` | ✅ | ✅ | ⏳ | ⏳ | `?date=` deep link; one tab stop in the grid; arrows, Enter, Page Up/Down; day queue; "Create post for [date]" |
| `/analytics` | ⚠️ | ⚠️ | ⏳ | ⏳ | axe only; charts have summaries and data tables; seeded users have little analytics data |
| `/autopilot` inbox and review panel | ✅ | ✅ | ⏳ | ⏳ | find a draft by name; read persona, sources and quotes; approve to the next slot, then check it in Calendar; focus returns to the next draft; voice samples can't be scheduled |
| `/autopilot` runs, persona cards, Stop all | ✅ | ✅ | ⏳ | ⏳ | failed run shows its reason; paused persona says so; Run research dialog returns focus to its menu; Stop all can be cancelled or confirmed |
| `/autopilot` auto-publish, delete persona, company context | ⚠️ | ⚠️ | ⏳ | ⏳ | axe and code review only; no scripted flow |
| `/autopilot/new`, `/autopilot/[id]` persona form | ⚠️ | ⚠️ | ⏳ | ⏳ | axe on new and edit; labelled posting-window groups; no scripted save flow |
| `/autopilot/studio` Writing voices | ⚠️ | ⚠️ | ⏳ | ⏳ | axe only |
| `/autopilot/ai` AI keys | ⚠️ | ⚠️ | ⏳ | ⏳ | axe; keys are masked and only "key ending in ••••1234" is exposed; no add-key flow scripted (it would need a real provider key) |
| `/autopilot/credits` | ⚠️ | ⚠️ | ⏳ | ⏳ | axe only |
| `/settings/profile`, `/preferences`, `/connections`, `/billing` | ⚠️ | ⚠️ | ⏳ | ⏳ | axe; Preferences switches are `role=switch` with label and description |
| `/admin/ops` | ⏳ | ⏳ | ⏳ | ⏳ | admin only; not tested |
| `/settings/contact` Help & contact | ✅ | ✅ | ⏳ | ⏳ | error and invalid-form flows tested |
| Autopilot flag off (new user) | ⏳ | ⏳ | ⏳ | ⏳ | seeded users have Autopilot on |

## Manual screen-reader script (about 20 minutes per reader)

Use NVDA 2024+ with Chrome (Windows) and VoiceOver with Safari (macOS). Sign in with a seeded emulator user (see "How it's tested") or the demo account.

1. **Page identity.** Open each sidebar link. Check that the announced page title and h1 match (for example "Posts | LinkedLoom" and then "Posts"), and that focus lands on the heading.
2. **Landmarks.** Use the landmark list (NVDA: D or Insert+F7; VO: rotor → Landmarks). Check that there is one main, a named primary navigation and a breadcrumb.
3. **Skip link.** Reload, press Tab once and check that "Skip to main content" is announced. Press Enter and check that the next Tab stays inside main.
4. **Posts.** Search for "standups" and check that the result count is spoken without focus moving. Arrow across the status tabs. Open "Post actions for …" and choose Unschedule; check that focus returns to the menu button.
5. **Calendar.** Tab into the date grid and check that the instructions are read. Arrow to a day with posts and check that the day name includes the post count. Press Enter and read the queue.
6. **Autopilot review.** Open a draft from the inbox. Check that the persona, the "Sources and supporting quotes" heading and each source link are announced. Approve it, and check that the scheduled time is spoken once and focus returns to the inbox.
7. **Voice sample.** Open it and check that it is announced as a voice sample with no Approve action.
8. **Content Studio.** Check that Post text is the first field after the heading. Expand "Write with AI" and check that the expanded/collapsed state is spoken. Check that the preview's Like/Comment/Share are not reachable.
9. **Dialogs.** Open Schedule and check that the dialog name and time zone are read. Press Escape and check that focus returns to the button that opened it.
10. **Errors.** Submit Help & contact empty. Check that the first invalid field is focused and its error is read.
11. **AI keys.** Check that no full key is ever read out, only "key ending in …".

Record results in the screen-reader columns above (✅ / ⚠️ with a note / ❌).
