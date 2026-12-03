# Open questions

Tag each `[for Aryan]` or `[for Planner]`. When answered, delete here and log in `DECISIONS.md`.

- [for Aryan] Product name? (working name: Budget River)
- [for Aryan] Approve the three "pending Aryan review" decisions in `DECISIONS.md`?
- [for Planner] Should 50/30/20 adapt when the remainder is very small (< $50/paycheck)? Current: no, just warn.

## Added by Builder, 2026-12-03 (first read of the docs)

### Money engine (`docs/03`)
- [for Planner] **Shortfall pseudocode bug (Step 5).** `if P < reserve: reserve = P, shortfall = reserve − P` always gives shortfall 0, because reserve is changed first. I'll read it as `shortfall = reserve − P; reserve = P`. Please confirm and fix the doc.
- [for Planner] **Rounding of bill equivalents (Step 2).** `weekly × 52 / 12` and `biweekly × 26 / 12` aren't whole cents. The doc says "all rounding is floor", but floor underfunds bills by up to 1¢ each, and Step 3 already uses `ceil` for R. Proposal: `ceil` for anything that funds bills (F, R), `floor` for everything else. OK?
- [for Planner] **Timing gap before the first payday (Step 4).** If a bill is due before the month's first payday (for example rent on the 1st, payday on the 2nd) and the pool is too small, there's no "earlier base paycheck" to move money from. Should it be a straight dry-channel warning, or should we take it from the previous month's last paycheck?
- [for Planner] **Timing gap takes from fun first.** This clashes with "fun always gets its 20% / fun is never zero". Is it OK for a top-up to bring fun to $0 on that paycheck, or should fun keep a floor?
- [for Planner] **Extra money left in the pool.** A top-up makes the pool end the month higher than it started, and later paychecks still send the full R. Should that extra stay in the pool (it lowers next month's need), or be given back to the other channels?
- [for Planner] **First month starts mid-month.** Today is Dec 3; anyone who signs up mid-month already paid some bills and received some paychecks. Does the engine plan only the days left (skipping bills and paychecks already past), or wait until the 1st? The worked example also expects the pool to start at the full rent amount ($1,200); a new user usually won't have that.
- [for Planner] **Seeding the pool from the chequing balance (onboarding step 7).** Chequing also holds fun and essentials money, so using the whole balance as `poolStartCents` could overstate what's set aside for bills. Use all of it, or ask "how much of this is for bills?"
- [for Planner] **Interest rounding.** `floor` on monthly interest makes payoff dates a little too optimistic over 600 months. Would you prefer `ceil` (the cautious choice)?

### Data and tracking (`docs/06`, `docs/04`)
- [for Planner] **No way to record what actually happened.** The tables hold the *plan*, but nothing records "Rent paid", "$84.12 sent to Visa", or "$50 moved to savings". So nothing lowers `debts.balance_cents`, raises `pond.balance_cents` or `savings_goals.saved_cents`, and "planned vs done" (channel sheet) has no data. Do we need a `payments`/`movements` table and "mark as paid" actions in v1? (Needed by M2/M3.)
- [for Planner] **Credit-card spending vs the plan.** If fun or groceries are paid by credit card, that card's balance grows, but the engine only knows the card's minimum and the planned extra payment. Is v1 fine ignoring this (the user updates the balance by hand), or should card purchases feed into the plan?
- [for Planner] **"Savings reservoir" has no table.** With no savings goals, savings go to a general reservoir (Step 5), but `docs/06` has nowhere to store its balance. Add it to `pond`-style storage, or create a default savings goal automatically?

### Statement import (`docs/05`)
- [for Aryan] **Scanned PDF goes to Gemini without redaction.** The "my statement is a scan" fallback sends the whole PDF image, including name, address and account number. That breaks "redact before any AI call", and also the privacy copy we show users. Options: (a) drop scan support in v1, (b) keep it with a separate, clear warning. My suggestion is (a).
- [for Planner] **Upload size limit on Vercel.** Vercel functions accept request bodies of only about 4.5 MB, so 3 × 10 MB PDFs won't fit in one request. Options: lower the limit to ~4 MB per file and send one file per request, or upload somewhere temporarily (which conflicts with "never stored"). Suggest: one file per request, max 4 MB.

### Small things
- [for Planner] `docs/01` lists pay as weekly / bi-weekly / monthly, but `02`, `03` and `06` also have **semi-monthly**. I'll build all four unless told otherwise.
- [for Planner] CLAUDE.md says "every table has `user_id`", but `challenges` (global) and `profiles` (`user_id` is the primary key) are exceptions. Fine as long as CLAUDE.md mentions it. OK to add that note?
- [for Aryan] M0 needs a Google OAuth client (Google Cloud Console) for "Sign in with Google", plus Supabase and Vercel accounts. Do you have these, or should M0 ship magic link only and add Google in M2?
- [for Aryan] **Sign-in email limit.** Supabase's free built-in email sender allows only a few emails per hour for the *whole project*, so with public sign-up, real users will see "too many emails" quickly. Fix: connect our own email sender (custom SMTP, e.g. Resend, which has a free tier; needs a domain we own). Do it before launch (M6), or sooner? Needs a domain decision.
