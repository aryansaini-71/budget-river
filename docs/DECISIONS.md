# Decisions log

Append-only. Format: `date | decision | decided by | why`

| Date | Decision | Decided by | Why |
|---|---|---|---|
| 2026-12-03 | Phone-first website (PWA), not a native iOS app | Aryan | Faster to build, no App Store, works on any phone |
| 2026-12-03 | Main purpose: clear plan for upcoming pay; monthly plan filled by weekly/bi-weekly/monthly paychecks | Aryan | Core user need |
| 2026-12-03 | The site decides the split; user can override any amount and add a note | Aryan | Plan without effort, flexibility when needed |
| 2026-12-03 | Waterfall: bills + essentials + debt minimums → 20% fun → $1,000 pond → 50% extra debt / 30% savings | Aryan (approved Planner proposal) | Debt-focused but sustainable |
| 2026-12-03 | Fun always gets 20%, even while the pond fills | Aryan (approved Planner proposal) | $0 fun for ~8 weeks makes people quit |
| 2026-12-03 | Bills funded evenly per paycheck into a bills pool | Aryan (approved Planner proposal) | One weekly paycheck can't cover rent alone |
| 2026-12-03 | Paid-off debt's minimum rolls 100% to the next debt | Aryan (approved Planner proposal) | Faster payoff (snowball rollover) |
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
| 2026-12-03 | Engine rounding: `ceil` for anything that funds bills (bill equivalents, F, R, top-ups) and for monthly interest; `floor` for the remainder split, leftover cents → savings | Aryan (approved Planner proposal) | Never underfund a bill; cautious debt projections |
| 2026-12-03 | Step 5 shortfall fix: compute `shortfall = reserve − P` before setting `reserve = P` | Aryan (approved Planner proposal) | Doc bug found by Builder |
| 2026-12-03 | A timing gap may take fun to $0 on that paycheck, with a visible reason; bills come before fun | Aryan (approved Planner proposal) | "Fun ≥ 20%" protects fun from the pond/split, not from a due bill |
| 2026-12-03 | Gap before the month's first payday → dry-channel warning only; never reach into a past month | Aryan (approved Planner proposal) | Past money is spent; required pool start prevents it in steady state |
| 2026-12-03 | Money added by a top-up stays in the pool and carries into next month | Aryan (approved Planner proposal) | Stops the same gap recurring |
| 2026-12-03 | New `requiredPoolStart(month)` = smallest start that keeps the pool ≥ 0 (worked example: $988.25) | Aryan (approved Planner proposal) | Needed for onboarding and the setup month |
| 2026-12-03 | Setup month: plan only the rest of the sign-up month, with a pool catch-up toward next month's required start; doesn't count as a level | Aryan (approved Planner proposal) | Users sign up mid-month |
| 2026-12-03 | Onboarding asks how much of chequing is set aside for bills (pre-filled from required pool start), not the whole balance | Aryan (approved Planner proposal) | Chequing also holds fun/essentials money |
| 2026-12-03 | New `movements` table; all balance changes go through it in one RPC transaction; "Mark as done" actions in M3 | Aryan (approved Planner proposal) | The plan needs a "done" side; balances must change |
| 2026-12-03 | Credit card purchases count as channel spending; card balance updated by `balance_correction` (by hand or from an imported card statement) | Aryan (approved Planner proposal) | Keeps v1 simple and honest |
| 2026-12-03 | Default "General savings" goal per user (no target, ranked last, undeletable) is the savings reservoir | Aryan (approved Planner proposal) | No extra table needed |
| 2026-12-03 | Scanned PDFs not supported in v1; never send unredacted statements to Gemini | Aryan (approved Planner proposal) | Privacy promise |
| 2026-12-03 | Uploads: one file per request, max 4 MB each, up to 3 files | Aryan (approved Planner proposal) | Vercel ~4.5 MB request body limit |
| 2026-12-03 | All four pay frequencies (weekly, biweekly, semimonthly, monthly) in v1 | Aryan (approved Planner proposal) | Docs 02/03/06 already had semimonthly |
| 2026-12-03 | 50/30/20 does not adapt to small remainders in v1; show a warning instead | Aryan (approved Planner proposal) | Simple, predictable rule |
| 2026-12-03 | Magic link only until M6; Google sign-in and own email sender (e.g. Resend) + domain in M6, before anyone else signs up | Aryan (approved Planner proposal) | Only Aryan uses it until then; Supabase's built-in email is rate-limited |
| 2026-12-03 | `profiles` (PK = user_id) and `challenges` (global, read-only) are the exceptions to "every table has user_id"; Builder notes this in CLAUDE.md | Aryan (approved Planner proposal) | Builder's question |
| 2026-12-03 | Product name: **BudgetRiver** | Aryan | Keeps the river theme |
| 2026-12-03 | No Google sign-in for now (magic link only); revisit in M6 before other users | Aryan | Only Aryan uses it for now |
| 2026-12-03 | Weekly/biweekly bills get `bills.anchor_date` (required for those frequencies, check constraint); cash flow generates their due dates from it. `due_day` stays for monthly/yearly, `due_month` for yearly | Aryan (approved Planner proposal) | Builder question: weekly bills had no way to say which dates they're due |
| 2026-12-03 | Yearly bills use a per-bill set-aside (`bills.set_aside_cents`, movement `to_bill_set_aside`): monthly set-aside = `ceil((amount − set_aside) / monthsUntilDue)` (due month counted, min 1), back to `ceil(amount / 12)` after paying. Part of F/R but kept out of the pool and `requiredPoolStart`; no setup-month catch-up for them; onboarding asks what's already saved | Aryan (approved Planner proposal) | Builder question: a yearly bill would otherwise inflate the pool requirement and the setup-month catch-up |
| 2026-12-03 | Essentials and yearly set-asides are split evenly over the month's base paychecks (each part ceil, last takes the rest); with several pay schedules each schedule's share is weighted by base income, like R | Aryan (approved Planner proposal) | Builder implementation note (Planner update 3) |
| 2026-12-03 | Dry channel: pool floors at $0; the unpaid amount is the first claim on the next base paycheck's reserve ("Catching up $X for <bill>"), or next month's first base paycheck if none is left | Aryan (approved Planner proposal) | Builder implementation note; a floored pool alone would hide the missing money (Planner update 3) |
| 2026-12-03 | Extra debt left over after every debt is paid goes to savings | Aryan (approved Planner proposal) | Builder implementation note (Planner update 3) |
| 2026-12-03 | Warn when a base paycheck's remainder X < `LOW_REMAINDER_CENTS` (5000); the split still runs | Aryan (approved Planner proposal) | Builder implementation note (Planner update 3) |
| 2026-12-03 | Catch-up pays the late bill directly (not kept in the pool); essentials and yearly set-asides come only from reserve money actually received, with an "Essentials short $X this week" warning when short | Aryan (approved Planner proposal) | Builder implementation choices (Planner update 4) |
| 2026-12-03 | A Step 5 reserve shortfall does not carry into next month; only unpaid bills carry. Next month's pool start = this month's ending pool; warn at month start when the pool is below `requiredPoolStart` | Aryan (approved Planner proposal) | Builder open point; the lower pool balance carries the effect (Planner update 4) |
| 2026-12-03 | Pool target = highest `requiredPoolStart` over the next 12 months (yearly bills excluded), recomputed when pay schedules, bills or essentials change. Every month, a pool below target builds toward it: `target − start` spread over the month's base paychecks (ceil, last takes the rest), added to reserve, out of X before the split. Replaces the setup-month-only catch-up. Warnings: `poolShort` vs `requiredPoolStart`, softer "Building your bills pool: $X to go" vs target. Onboarding step 7 uses the target | Aryan (approved Planner proposal) | Builder found the pool doesn't refill for months with earlier bills (Planner update 5) |
| 2026-12-03 | docs/03 worked example starts the pool at $1,420.00 (= its `poolTarget`, steady state); a second example "Building the pool" starts at $1,200.00 (5500 build per base paycheck, X = 11325). A pool-build part a short paycheck can't cover is not carried; next month's build picks it up | Aryan (approved Planner proposal) | Builder question after update 5 (Planner update 6) |
