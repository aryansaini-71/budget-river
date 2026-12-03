# Status

_Updated by Builder Claude at the end of every session._

**Current milestone:** M0 — Setup (planned, waiting for Aryan's OK)
**Last updated:** 2026-12-03 by Builder (session 1)

## Done
- Product planning complete (docs 01–10)
- Builder read every doc and checked the worked example in `docs/03` by hand. All numbers match: F 212700, R 53175, the pool path, the pond fill, and the 70000 split.
- Added 17 questions to `docs/QUESTIONS.md` (engine edge cases, missing "actual payments" tracking, import limits, privacy of the scan fallback)
- Proposed the M0 checklist (below)

## Machine check (Aryan's PC, 2026-12-03)
- Not installed: Node.js, pnpm, Docker Desktop, Supabase CLI, Vercel CLI. These must be installed before M0 can start.
- Git remote: `github.com/aryansaini-71/budget-river`

## Next — M0 plan (waiting for OK)
1. Aryan installs Node.js LTS (22+), then turns on pnpm (`corepack enable pnpm`). Docker Desktop is also needed, for local Supabase.
2. Aryan reads and approves the core skills (Superpowers, supabase agent-skills, vercel-react-best-practices), then they get installed
3. Scaffold Next.js (TS, Tailwind, App Router, `src/`) on branch `m0-setup`
4. shadcn/ui init; Vitest (+ one smoke test of `lib/money.ts` stub) and Playwright (one home-page test)
5. Scripts: `dev`, `test`, `test:e2e`, `lint`, `typecheck`; `.env.example`; `.gitignore` covers `.env*`
6. Supabase CLI (as a dev dependency) → `supabase init` + `supabase start`; magic-link sign-in page + middleware; local test via Inbucket
7. Hosted Supabase project + Vercel project (Aryan creates the accounts); env vars set in Vercel; deploy
8. Google sign-in (needs a Google OAuth client), unless deferred
9. Update CLAUDE.md commands, STATUS, DECISIONS

## Blockers
- Toolchain not installed (see above)
- Accounts needed: Supabase, Vercel, Google Cloud (OAuth)
