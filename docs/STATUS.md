# Status

_Updated by Builder Claude at the end of every session._

**Current milestone:** M0 — Setup ✅ done (2026-12-03). Next: M1 — Money engine
**Last updated:** 2026-12-03 by Builder (session 1)
**Live:** https://budget-river.vercel.app (Vercel, deploys from `main`)

## Done
- Read all docs; checked the docs/03 worked example by hand (all numbers match); 18 questions in QUESTIONS.md
- Decision: no Docker, so dev uses a hosted Supabase free-tier project (DECISIONS, CLAUDE.md, docs/06, docs/07 updated)
- Project skills installed after review: `supabase`, `supabase-postgres-best-practices`, `vercel-react-best-practices` (pinned in `skills-lock.json`)
- Next.js 16 app (TS, Tailwind 4, App Router, `src/`), shadcn/ui (Radix)
- Vitest + Playwright. `pnpm lint`, `pnpm typecheck`, `pnpm test` (4) and `pnpm test:e2e` (3, phone size) pass
- Magic-link sign-in: `/sign-in` → email → `/auth/confirm` → `/river` placeholder → Sign out. **Tested for real** on localhost (Chrome) against the hosted dev project
- `/auth/confirm` logs Supabase's error code when a link fails; the session is read at request time (fixed a Cache Components error)
- PR aryansaini-71/budget-river#1 merged into `main`; Vercel deploy is live. Home page and signed-out redirect checked on the live site
- **M0 done check passed:** Aryan signed in on his phone at the live URL (after waiting out the Supabase email limit)
- Supabase free email sender limit hit while testing → clearer error message; custom SMTP question added for Aryan

## Not done / not verified
- Google sign-in (see QUESTIONS: ship magic link first?)
- Superpowers plugin (Aryan installs it with `/plugin`)
- `supabase link` (CLI → hosted project): deferred to M2, when the first migration exists. Needs Aryan's Supabase login + DB password

## Setup notes (for future sessions)
- Local env: `.env.local` (git-ignored) holds `NEXT_PUBLIC_SUPABASE_URL` (no `/rest/v1/` suffix) and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- Vercel env: the same two, plus `ENABLE_EXPERIMENTAL_COREPACK=1` (so Vercel uses pnpm 12)
- Supabase Auth URL config must list every origin that sends sign-in links (`http://localhost:3000/**`, `https://budget-river.vercel.app/**`)
- Default magic-link emails use `?code=` links that only work in the browser that asked. The `token_hash` email template (see docs/07) works from any browser

## Planner update 1 (applied 2026-12-03, approved by Aryan)
- Docs 01, 02, 03, 05, 06, 08 updated: rounding rule, timing gaps, `requiredPoolStart`, setup month, `movements` table, default "General savings" goal, no scanned PDFs, 4 MB one-file uploads, credit card statements
- Product name **BudgetRiver** (docs, CLAUDE.md, app title and home page); Google sign-in moved to M6; all pending decisions approved
- QUESTIONS.md: everything answered; only "which domain?" left (needed by M6)

## Planner update 2 (applied 2026-12-03, approved by Aryan)
- Weekly/biweekly bills: `anchor_date`. Yearly bills: per-bill set-aside (`set_aside_cents`, `to_bill_set_aside` movement), kept out of the pool and `requiredPoolStart`. Docs 02, 03, 06 updated

## Next
1. M1: the money engine, test-first: `lib/money.ts`, then Steps 1–7 from docs/03, including the new checklist tests (`requiredPoolStart` = 98825; setup month starting Jan 20 2027; yearly set-aside $400 × 3 then $100; weekly bills from `anchorDate`)

## Blockers
- None
