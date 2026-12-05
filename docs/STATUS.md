# Status

_Updated by Builder Claude at the end of every session._

**Current milestone:** M2 — Database + manual onboarding (in progress, branch `m2-db`)
**Last updated:** 2026-12-04 by Builder (session 1, continued; M2 built)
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

## M1 (merged into `main` directly, Aryan's choice; no GitHub PR)
- Done, test-first (65 tests green): `lib/money.ts` (integer cents, BigInt multiply-divide), dates, Step 1 paydays (incl. bonus paychecks and overrides), Steps 2–3 (F, R, yearly set-asides), Step 4 (pool simulation, timing-gap top-ups, dry warnings, `requiredPoolStart` = 98825), Step 5 waterfall, Step 7 bonus wave, routing to debts by rank and goals, `planMonth()` in `src/lib/engine/index.ts`
- Worked example passes to the cent; property test (300 random months): channels always add up to P
- Small details the spec left open are in docs/03 "Implementation notes"
- Planner update 3 applied (approved by Aryan): essentials/yearly weighted by schedule income; unpaid bills after a dry channel are caught up from the next base paycheck (or carried to next month via `unpaidCarryOut` → `unpaidCarryIn`); `LOW_REMAINDER_CENTS`
- Planner update 4 applied (approved by Aryan): "Essentials short" paycheck warning, "pool short" month-start warning, `nextMonthInput()` (pool, pond, unpaid bills carry to next month; tested)
- Planner update 5 applied (approved by Aryan): `poolTarget()` (max `requiredPoolStart` over 12 months; worked example = 142000), pool build every month (lowers X), `poolBuilding` warning, docs/02 step 7 and docs/03 updated
- Planner update 6 applied (approved by Aryan): worked example starts at $1,420; second example "Building the pool" ($1,200 start) in docs/03 and tests
- Planner update 8 (code review, approved by Aryan): fixes 1–3 done (yearly set-asides carry month to month, final minimum payment, only paid minimums reduce balances); M5 caching note in docs/08; M2 question about semi-monthly dates and moved paydays in QUESTIONS.md

- M1 rest done, test-first: setup month (`planFromDate`), Step 6 rollover + month-to-month balances, allocation overrides (capped warnings, Step 4 re-run on reserve changes, `unmatchedOverrides`), debt projections (`projectDebts`, `compareStrategies`, `impactOf`, "This debt is growing", 600-month cap). 101 engine tests + 8 others green
- Planner update 7 applied (approved by Aryan): pool build from the projected month-end pool (setup month no longer overshoots), debt-free date shown as month + year in the UI (docs/04)
- No open Planner questions

## Next
1. **M2 plan** (docs/08, 06, 02, 07):
   - **Needs Aryan first:** (a) `pnpm supabase login` + `pnpm supabase link` to the dev project (his Supabase login + DB password, typed by him); (b) `SUPABASE_SECRET_KEY` in `.env.local` (server only) so RLS tests can create 2 throwaway test users without sending emails
   - A. Migrations, one per change: profiles + pond + default "General savings" goal created on sign-up (trigger); accounts, pay_schedules, paycheck_overrides, bills, essentials, debts, savings_goals; movements + balance-update RPC (one transaction); month_plans, allocation_overrides; transactions, imports, recurring_merchants, category_limits, challenges / user_challenges. RLS + `user_id` index on each; generate `src/lib/db/types.ts`
   - B. RLS integration tests (Vitest, users A/B) for every table; RPC tests
   - C. `buildEngineInput(rows)` (pure, tested) → run engine in a server action → upsert `month_plans`
   - D. Onboarding steps 3–7 (react-hook-form + Zod, validation rules from docs/02, card → debt link, drag order with snowball/avalanche chips + `compareStrategies`), then engine output as a plain list on /river
   - Done when: Aryan enters his real income, bills and debts and sees the engine output as a plain list

## M2 progress (branch `m2-db`, pushed for Planner review)
- CLI logged in and linked to the dev project (`neuxbuiicopejamhbeig`); `SUPABASE_SECRET_KEY` in `.env.local`
- **Parts A + B done:** 5 migrations **applied to the dev project**: core tables, movements + `apply_movement` / `correct_balance`, sign-up defaults trigger, import / spend tables, least-privilege grants. See docs/06 "As built"
- **Security fix:** the dev project had Supabase's old default privileges (everything granted to `anon` / `authenticated`), which let a user edit balances directly. Fixed with the `least_privilege_grants` migration; tests now check it (docs/06)
- RLS + RPC integration tests in `tests/db/`: `pnpm test:db` **25/25 green** against the dev project; throwaway users are deleted afterwards
- Advisors: no performance warnings; 2 accepted security warnings (the two balance RPCs are SECURITY DEFINER by design); leaked-password protection is off (Aryan, optional)
- `src/lib/db/types.ts` generated (`pnpm db:types`)
- Planner update 10 applied: lock-down tests for the balance functions (B with A's ids fails and changes nothing; anon blocked; catalog checks); `movements.balance_after_cents` on corrections; engine: semi-monthly `1_15` / `15_last`, weekend paydays → Friday before, "Paid on a different day?" (`newDate`; branch `engine-paydays`, merged into `m2-db`); schema: `semimonthly_pattern`, override `new_date`. 7 migrations applied; `pnpm test` 129, `pnpm test:db` 31 green
- **Part C done:** `src/lib/plan/` — `buildEngineInput` (pure; worked-example rows give the identical plan), `planThrough` (carry from the last saved plan, setup month from `profiles.plan_start_date`), `recomputeMonthPlan` → `month_plans` (ended months frozen). New `profiles.plan_start_date` / `pool_start_cents`
- **Part D done:** onboarding steps 3–7 at `/onboarding/*` (react-hook-form + shared Zod schemas, card → debt link, drag order with snowball/avalanche chips and an in-browser comparison, pool pre-fill, bills-bigger-than-income warning); /river shows the month plan as a plain list (debt-free month, warnings, per-paycheck channels)
- Tests: `pnpm test` 152, `pnpm test:db` 34, `pnpm test:e2e` 4 (new: the whole onboarding flow with a throwaway user, no email)
- **M2 done check is Aryan's:** enter your real income, bills and debts at /onboarding and check the list on /river

## Blockers
- None
