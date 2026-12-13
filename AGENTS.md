# AGENTS.md — LinkedLoom (instructions for coding agents)

Private SaaS (Next.js 16 + Firebase). Code map: [`AGENT.md`](AGENT.md). Deploy/ops: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). Launch blockers: [`PRODUCTION_READINESS_CHECKLIST.md`](PRODUCTION_READINESS_CHECKLIST.md).

## Resuming the AI Autopilot feature (in progress)

**Start with [`docs/ai-autopilot/HANDOFF.md`](docs/ai-autopilot/HANDOFF.md)** – status, commands, gotchas and decisions; **§19 lists everything still missing before launch**. (`docs/ai-autopilot/` and `docs/reddit-integration/` are local, gitignored planning folders; they exist on the owner's machine.)

**Next build (agreed, not started): multiple workspaces per user** – plan in [`docs/PLAN.md`](docs/PLAN.md) §1; do it before billing (A6).

Short version: A1–A5 are built and tested in emulators with mocked AI (unit, rules and e2e suites all run). Launch hardening is in: instance caps, per-user rate limits, `proxy.ts` redirects, error pages, CSP/security headers, password reset + email verification, LinkedIn expiry notice, `/admin/ops` + hourly `opsAlerts`, security e2e suite, CI. Production branch is `prod-v2`. Nothing is deployed, and nothing has run against real AI, real feeds or a real LinkedIn post yet.

## Rules

1. **Never run `git commit`, `git push`, or create/switch branches.** The owner does all git. Read-only git commands are fine.
2. **No AI attribution lines** (no "Co-Authored-By: …") in commits, PRs or any other output.
3. **Graph-first navigation**: for "where does X live / what calls Y" questions, check `graphify-out/graph.json` first (`graphify query|explain|path`), then verify in the live code before editing (the graph may be stale).
4. Scope guardrails: Autopilot is **LinkedIn-only**, manual approval by default (auto-publish is opt-in per persona, off by default); **Reddit is on hold**; never loosen `functions/src/autopilot/research/safe-fetch.ts` (SSRF guard); keep heavy SDKs lazy-loaded in `functions/`.
5. Windows/PowerShell: wrap string concatenations in parentheses when building arrays of replacement pairs (`+` binds looser than `,`); prefer the editor tools for multi-line edits.

## Verify your work (from `functions/`)

```bash
npm run build && npm test          # ~230 unit tests (run from PowerShell, not Git Bash)
npm run lint                       # ESLint 9 flat config
npm run test:rules                 # 13 rules tests (needs Java)
npm run test:e2e                   # ~145 emulator tests incl. security.e2e, mocked AI (~12 min)
# repo root:
npx tsc --noEmit && npx vitest run && npm run build
```
On Windows a leftover Firestore emulator (`java` on port 8080) can block the next run – stop it first.
