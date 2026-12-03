# Open questions

Tag each `[for Aryan]` or `[for Planner]`. When answered, delete here and log in `DECISIONS.md`.

_All session-1 questions were answered by Planner update 1 (2026-12-03, approved by Aryan) and logged in `DECISIONS.md`._

- [for Aryan] (not urgent, needed by M6) Which domain will BudgetRiver use? The own email sender for sign-in links (e.g. Resend) needs a domain we own.

- **[for Planner]** (2026-12-03) Setup month + pool build: `build = poolTarget − poolStart` overshoots when most of the month's bills were paid before sign-up. Sign up Jan 20 2027 with $1,200: the one remaining base paycheck (Jan 22) puts all of its X (168.25) into the pool build, so fun, extra debt and savings are $0, yet the pool ends January at **$1,570** ($150 over the $1,420 target), because Jan 22 also sends its full reserve while only Insurance and Visa are still due. (Full months aren't affected: they end where they start.) Option: `build = max(0, poolTarget − projected month-end pool without a build)` → here `142000 − 140175 = 1825`, X = 15000. Same result as today for every full month in the tests. Builder suggests it; built as specced until you decide.
- **[for Planner]** (2026-12-03) Debt-free *date* within a month: the projection is monthly, so I set the day by how much of the payoff month's debt money the last payment needs (`ceil(daysInMonth × used / available)`). That's what makes "Skip this $40 → N days sooner" show days (worked example: $40 → 1 day, $4.90 interest). Alternative: always the last debt's due day (then small amounts show 0 days almost always). OK as built?

