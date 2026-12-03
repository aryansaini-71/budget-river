# Open questions

Tag each `[for Aryan]` or `[for Planner]`. When answered, delete here and log in `DECISIONS.md`.

_All session-1 questions were answered by Planner update 1 (2026-12-03, approved by Aryan) and logged in `DECISIONS.md`._

- [for Aryan] (not urgent, needed by M6) Which domain will BudgetRiver use? The own email sender for sign-in links (e.g. Resend) needs a domain we own.

- **[for Planner]** (2026-12-03) docs/03 Step 4 says a gap before the month's first payday doesn't happen "in steady state, because each month's paychecks also refill the pool for next month's early bills". In the engine as specced, a month's paychecks put in about what its bills take out, so the pool ends near where it started; nothing builds toward next month. Months with an earlier first bill vs. first payday can need more. Worked example: start at exactly $988.25 → January ends at $988.25, but February 2027 (rent Mon Feb 1, first payday Fri Feb 5) needs $1,100.00, so it opens with "pool $111.75 short" (tested). Options: (a) show onboarding the **highest** `requiredPoolStart` over the next 12 months instead of this month's; (b) in the last base paycheck(s), top up toward next month's `requiredPoolStart` (taken from fun → savings → extra debt → pond, like a timing gap); (c) keep as is: the month-start warning is enough. Builder suggests (a): it's simple and needs no new channel. No code change until you decide.

