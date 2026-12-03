# Open questions

Tag each `[for Aryan]` or `[for Planner]`. When answered, delete here and log in `DECISIONS.md`.

_All session-1 questions were answered by Planner update 1 (2026-12-03, approved by Aryan) and logged in `DECISIONS.md`._

- [for Aryan] (not urgent, needed by M6) Which domain will BudgetRiver use? The own email sender for sign-in links (e.g. Resend) needs a domain we own.

- **[for Planner]** (2026-12-03, for M2) Semi-monthly pay dates: the engine pays on the 1st and 15th. Should users choose between "1st & 15th" and "15th & last day of the month" (both are common in Canada)? And moved paydays: when a payday falls on a weekend or holiday, employers usually pay the business day before. Should the engine shift paydays (needs a holiday list per province), or should the user fix those weeks with a paycheck override?

- **[for Planner]** (2026-12-03, M2) `movements.amount_cents` is "always positive; kind gives the direction", but a `balance_correction` can go up or down. As built, only `balance_correction` stores the signed difference (new − old) through `correct_balance`. OK, or do you prefer two kinds (`correction_up` / `correction_down`)?

