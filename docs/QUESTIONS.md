# Open questions

Tag each `[for Aryan]` or `[for Planner]`. When answered, delete here and log in `DECISIONS.md`.

_All session-1 questions were answered by Planner update 1 (2026-12-03, approved by Aryan) and logged in `DECISIONS.md`._

- [for Aryan] (not urgent, needed by M6) Which domain will BudgetRiver use? The own email sender for sign-in links (e.g. Resend) needs a domain we own.


- **[for Planner]** (2026-12-04, M2) Moved paydays, two Builder choices to confirm: (a) a paycheck moved into the **next** month ("Paid on a different day?" after the month ends) stays in its normal month and is credited on that month's **last day**, mirroring "previous month → credited on the 1st"; (b) `new_date` must be within 31 days of the normal payday (database check), to catch typos. OK?

- **[for Planner]** (2026-12-04, M2 part C) Where a plan starts, Builder choices to confirm: `profiles.plan_start_date` (set when step 7 is first saved; its month is the setup month) and `profiles.pool_start_cents` (the step 7 answer). Each month after starts from the previous saved plan's ending pool and unpaid bills; debts, goals, the pond and yearly set-asides always come from the real balances in the tables. If months were skipped (no app visit), they're planned in a chain and saved as `complete` (max 24). OK?

- **[for Planner]** (2026-12-04, M2 part D) Editing a balance during onboarding (a debt's balance, a yearly bill's set-aside, the pond) is saved as a `balance_correction` movement with the note "Set during setup", since balances only change through movements. OK, or should onboarding edits not show up in history?
