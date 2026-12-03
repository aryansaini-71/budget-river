# Open questions

Tag each `[for Aryan]` or `[for Planner]`. When answered, delete here and log in `DECISIONS.md`.

_All session-1 questions were answered by Planner update 1 (2026-12-03, approved by Aryan) and logged in `DECISIONS.md`._

- [for Aryan] (not urgent, needed by M6) Which domain will BudgetRiver use? The own email sender for sign-in links (e.g. Resend) needs a domain we own.

## Added by Builder, 2026-12-03 (planning M1)
- [for Planner] **When do weekly and bi-weekly bills hit the pool?** Step 2 turns them into a monthly amount, but Step 4 (cash flow) debits bills "on their due date", and bills only have `dueDay` (1–31). A weekly bill needs a weekday or an anchor date (like pay schedules have). Proposal: give weekly/biweekly bills an `anchorDate` (a known due date) and debit them on every matching date in the month. OK?
- [for Planner] **Yearly bills and the pool.** A yearly bill is saved as `amount / 12` each month (sinking fund), but the whole amount leaves the pool in its due month. So `requiredPoolStart` for that month includes the whole yearly bill, and a setup month just before it would try to "catch up" the whole amount in a few paychecks. Proposal: `requiredPoolStart` counts a yearly bill only by what should have been saved so far (`amount × monthsElapsed / 12`, `ceil`), and the first year's shortfall becomes a warning ("Your $600 insurance is due in March; you'll have $150 saved") instead of a catch-up. OK?
