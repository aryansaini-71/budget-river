# Decisions log

Append-only. Format: `date | decision | decided by | why`

| Date | Decision | Decided by | Why |
|---|---|---|---|
| 2026-12-03 | Phone-first website (PWA), not a native iOS app | Aryan | Faster to build, no App Store, works on any phone |
| 2026-12-03 | Main purpose: clear plan for upcoming pay; monthly plan filled by weekly/bi-weekly/monthly paychecks | Aryan | Core user need |
| 2026-12-03 | The site decides the split; user can override any amount and add a note | Aryan | Plan without effort, flexibility when needed |
| 2026-12-03 | Waterfall: bills + essentials + debt minimums → 20% fun → $1,000 pond → 50% extra debt / 30% savings | Aryan (approved Planner proposal) | Debt-focused but sustainable |
| 2026-12-03 | Fun always gets 20%, even while the pond fills | Planner, pending Aryan review | $0 fun for ~8 weeks makes people quit |
| 2026-12-03 | Bills funded evenly per paycheck into a bills pool | Planner, pending Aryan review | One weekly paycheck can't cover rent alone |
| 2026-12-03 | Paid-off debt's minimum rolls 100% to the next debt | Planner, pending Aryan review | Faster payoff (snowball rollover) |
| 2026-12-03 | Extra paycheck months → "bonus wave" to #1 debt by default | Aryan (approved Planner proposal) | Most visible win |
| 2026-12-03 | User drags debts into payoff order | Aryan | User control |
| 2026-12-03 | No bank sync in v1; PDF statements read by Gemini AI | Aryan | Sync costs money + security burden; banks give PDFs |
| 2026-12-03 | Visual metaphor: river; each month = one level | Aryan | Shows a paycheck plan literally |
| 2026-12-03 | Onboarding: statement → last-month report → income → fixed expenses → accounts & cards → debts | Aryan (order proposed by Planner) | Statement pre-fills the forms |
| 2026-12-03 | Never store full account/card numbers or statement files | Planner | Security and privacy |
| 2026-12-03 | No Docker / no local Supabase (`supabase start`). Development uses a hosted Supabase **free-tier** project; migrations are pushed with `supabase db push`, types generated from the linked project | Aryan | Doesn't want Docker on his PC. Trade-off: RLS tests run against a hosted project, so use a separate dev/test project, never production data |
| 2026-12-03 | Stack versions at scaffold: Next.js 16.4 (Cache Components on, `proxy.ts` instead of middleware), React 19.3, Tailwind 4, shadcn/ui (Radix base, Nova preset), Vitest 5, Playwright 1.65, Zod 4, Supabase CLI as a dev dependency | Builder | Latest stable at scaffold time; Next's own defaults kept |
| 2026-12-03 | Supabase keys use the new names: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (browser-safe) and `SUPABASE_SECRET_KEY` (server only), replacing anon / service_role | Builder | Current Supabase recommendation; docs/07 updated |
| 2026-12-03 | Supabase client files live in `src/lib/db/` (client.ts, server.ts, proxy.ts, env.ts) as docs/07 says, not the `lib/supabase/` path from Supabase's example | Builder | Follow our folder layout |
| 2026-12-03 | `/auth/confirm` accepts both `token_hash` links and `code` links. Recommend switching the magic-link email template to the `token_hash` form, so links work when opened from a phone's mail app in a different browser | Builder | The default PKCE `code` link only works in the same browser that asked for it |
| 2026-12-03 | Vitest runs in a Node environment by default; component tests opt into jsdom per file. Playwright default project = 390×844 phone (Chromium) | Builder | Engine tests stay fast; phone-first rule |
| 2026-12-03 | Hosting live at https://budget-river.vercel.app, deploying from `main`; Vercel env `ENABLE_EXPERIMENTAL_COREPACK=1` to use pinned pnpm 12 | Builder (Aryan set up Vercel) | M0 deploy; lockfile alone would make Vercel pick an older pnpm |
| 2026-12-03 | `supabase link` deferred to M2 (first migration) | Builder | Not needed until there are migrations; needs Aryan's DB password |
