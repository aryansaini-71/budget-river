# 08 — Roadmap

Each milestone ends with something you can open on your phone. Don't start the next one until the current one's checklist is done.

## M0 — Setup
- [x] `pnpm create next-app` (TS, Tailwind, App Router, src/)
- [x] shadcn/ui init; Vitest + Playwright configured
- [x] Supabase hosted dev project (no Docker); Auth with magic link (Google sign-in moved to M6)
- [x] Copy `CLAUDE.md` + `docs/` into the repo; install skills from `09-skills.md` (Superpowers: Aryan installs via `/plugin`)
- [x] Deploy empty app to Vercel (https://budget-river.vercel.app)
**Done when:** you can sign in on your phone at the Vercel URL. ✅ 2026-12-03

## M1 — Money engine (no UI)
- [ ] `lib/money.ts` + tests
- [ ] Engine Steps 1–7 from `03`, test-first, one file per step
- [ ] Worked example test passes to the cent
- [ ] Debt projections + `impactOf`
- [ ] Full test checklist from `03` green
**Done when:** `pnpm test` runs the worked example and all edge cases.

## M2 — Database + manual onboarding
- [ ] Migrations for all tables in `06` with RLS + RLS tests (incl. `movements` + balance-update RPC, default "General savings" goal on sign-up)
- [ ] Onboarding steps 3–7 (forms, validation, card → debt link, drag order)
- [ ] Save → build EngineInput from DB → run engine → store `month_plans`
**Done when:** you can enter your real income, bills and debts and see engine output as a plain list.

## M3 — The river
- [ ] `<River>` SVG from engine output
- [ ] Home screen, next payday card, stat chips, alerts
- [ ] Paycheck detail with edits + allocation overrides + notes
- [ ] Mark as done: paycheck received, bill paid, debt payment sent, move to savings/pond; "Update balance"; planned vs done in channel sheets
- [ ] Debts tab with reorder + snowball/avalanche comparison
**Done when:** your real January plan shows as a river and edits recalculate it.

## M4 — Statement import
- [ ] `/api/import`: unpdf → redact → Gemini structured output → Zod → balance check
- [ ] Redactor tests on fake samples of the major Canadian banks
- [ ] Swipe cards; save transactions; dedupe
- [ ] Recurring detection; onboarding pre-fill (steps 1–2); wasted-money report
**Done when:** you upload your own last statement and the forms come pre-filled correctly.

## M5 — Spend less
- [ ] Category limits + alerts
- [ ] Leaks list (keep / cancel reminder)
- [ ] Challenges (5 starter challenges)
- [ ] Debt impact on spending rows
  - Note (Planner update 8): cache `impactOf` and the debt budgets (`monthlyDebtBudgets`) per stored month plan; they chain 36 `planMonth` runs, too slow to recompute for every spending row.
- [ ] Month complete screen + level counter

## M6 — Ship
- [ ] PWA manifest, icons, service worker, install prompt
- [ ] Accessibility pass (web-design-guidelines skill), reduced motion
- [ ] Security review (Trail of Bits skills + Supabase advisors), rate limits, error states
- [ ] Production project gets every migration, including `least_privilege_grants`; run the Supabase advisors (`supabase db advisors --remote`) on production before launch
- [ ] Privacy page, delete account, data export
- [ ] Own email sender for magic links (e.g. Resend) + a domain — **required before anyone but Aryan signs up** (Supabase's built-in sender is rate-limited)
- [ ] Google sign-in (Google Cloud OAuth client)
- [ ] Landing page (taste-skill)
**Done when:** a friend signs up on their phone and gets a river in under 5 minutes.

## Later
Bank sync · CSV import · push notifications on payday · custom split presets · household sharing · other themes (tree, city).
