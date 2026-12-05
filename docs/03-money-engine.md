# 03 — Money engine

**This file is the source of truth for every number the app shows.** The engine lives in `src/lib/engine/` as pure, deterministic TypeScript functions. All money is integer cents.

**Rounding rule:** anything that *funds bills* rounds **up** (`ceil`): bill monthly equivalents, F, R, timing-gap top-ups. Anything that *projects debt cost* rounds **up** (`ceil` on monthly interest — the cautious choice). Everything else (the split of the remainder) rounds **down** (`floor`), and leftover cents go to **savings** (or to the #1 debt if a rule says "all to debt").

## Inputs
```ts
type Frequency = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly';

interface EngineInput {
  month: { year: number; month: number };          // plan month, 1–12
  paySchedules: { id; amountCents; frequency: Frequency; anchorDate: string }[];
  paycheckOverrides: { date: string; scheduleId; amountCents }[];  // user edited a week
  bills: {
    id; name; amountCents; frequency: 'monthly'|'weekly'|'biweekly'|'yearly';
    dueDay: number;            // monthly + yearly
    dueMonth?: number;         // yearly only, 1–12
    anchorDate?: string;       // weekly + biweekly only: a known due date
    setAsideCents?: number;    // yearly only: saved toward it so far (default 0)
  }[];
  essentials: { id; name; monthlyCents }[];       // groceries, gas, transit — spent through the month
  debts: { id; name; balanceCents; aprBps: number; minPaymentCents; dueDay; rank: number }[];
  pond: { balanceCents; targetCents };             // default target 100000
  savingsGoals: { id; name; targetCents; savedCents; rank }[];
  poolStartCents: number;                          // bills pool balance at month start
  bonusRule: 'debt' | 'savings' | 'normal';        // default 'debt'
  allocationOverrides: AllocationOverride[];       // see "Overrides"
}
```
`aprBps` = APR in basis points (20.99% → 2099).

## Step 1 — Paychecks in the month
- Generate every payday in the month from each schedule's `anchorDate` + frequency:
  - weekly / biweekly: every 7 / 14 days from `anchorDate`, as they fall (weekends included).
  - semimonthly: `semimonthlyPattern` `1_15` (1st and 15th, the default) or `15_last` (15th and the last day).
  - monthly: the anchor's day, clamped to short months.
  - **Monthly and semimonthly paydays on a Saturday or Sunday move to the Friday before.** No holiday calendar in v1.
- Apply `paycheckOverrides`, matched by the paycheck's **normal date** (its scheduled day before any weekend move): a different `amountCents`, and/or `newDate` = the day the money arrives ("Paid on a different day?").
- A moved paycheck still belongs to its normal month, with the same base/bonus position. The plan credits it on the day it's paid, kept inside the month: paid in the previous month → credited on the 1st (pool simulation); paid after the month ends → credited on the last day. `PaycheckPlan.date` is the credited day, `paidDate` the real one.
  - Examples: Feb 2027 `15_last` → Feb 15 and Feb 26 (the 28th is a Sunday). May 2027 `1_15` → May 1 is a Saturday, paid Apr 30, still May's first base paycheck, credited May 1. Weekly, Good Friday Mar 26 2027 moved to Thu Mar 25 with an override.
- **Base count** per schedule: weekly 4 · biweekly 2 · semimonthly 2 · monthly 1.
- Paydays beyond the base count in a month are **bonus paychecks** (the later ones). Semimonthly and monthly never have bonus paychecks.

## Step 2 — Fixed monthly need (F)
Monthly equivalents:
- monthly bill → amount
- weekly bill → `amount × 52 / 12`
- biweekly bill → `amount × 26 / 12`
- yearly bill → its **monthly set-aside** (a per-bill sinking fund):
  `ceil((amount − setAsideCents) / monthsUntilDue)`, where `monthsUntilDue` counts from the plan month to the due month, **including the due month** (min 1). In the months after it's paid (set-aside back to 0, next due date a year away) this works out to `ceil(amount / 12)`.
  Example: $1,200 due in 3 months, $0 saved → $400/month for 3 months, then $100/month.
- essentials → monthlyCents
- each debt with balance > 0 → its minimum payment (+ any **rollover**, see Step 6)

`F = Σ bills + Σ essentials + Σ debt minimums (+ rollover)`

## Step 3 — Bills reserve per base paycheck (R)
One pay schedule: `R = ceil(F / baseCount)`.

Several pay schedules: each carries a share of F in proportion to its base monthly income.
`baseIncome_i = amount_i × baseCount_i`, `share_i = baseIncome_i / Σ baseIncome`, `R_i = ceil(F × share_i / baseCount_i)`.

Each base paycheck sends R into the **bills pool**. Essentials are drawn from the pool evenly on each base payday (`essentials / baseCount`) — that money moves to the "Essentials" channel for spending. Bills and debt minimums are paid out of the pool on their due date.

**Yearly bills are the exception:** their monthly set-aside is part of F (so part of R, taken from each base paycheck), but it does **not** go into the pool. On each base payday it moves to the bill's own `setAsideCents` (`yearlySetAside / baseCount`, `ceil`; the last base paycheck of the month takes the rest so the month's total is exact). The bill is paid from its set-aside on its due date. Movements: `to_bill_set_aside`, then `bill_paid` (see `06`).

## Step 4 — Cash-flow check (timing)
Simulate the month day by day. Order within a day: paycheck credits first, then bill debits.
- `pool = poolStartCents`
- on each base payday: `pool += R − essentialsPerPaycheck − yearlySetAsidePerPaycheck`
- on each due date: `pool −= bill` (monthly bills on `dueDay`; weekly/biweekly bills on every date generated from `anchorDate` + 7 / 14 days that falls in the month)
- **Yearly bills never touch the pool** (paid from their own set-aside), so they are not in the cash-flow simulation or in `requiredPoolStart`.
- If `pool` would go below 0 on any day → **timing gap** of `g` cents. Fix it by moving `g` into the reserve of the latest base paycheck before that date, taken from that paycheck's remainder in this order: **fun → savings → extra debt → pond**. If that's not enough, show a **dry channel** warning: "You're short $X for <bill> on <date>."
- **A timing gap may take fun to $0 on that paycheck.** Bills come before fun. ("Fun always gets 20%" only protects fun from the *pond and the split*, not from a bill that's actually due.) Show the reason on that paycheck: "Fun paused this week to cover Rent on the 1st."
- **Gap before the first payday of the month** (no earlier base paycheck in this month to take from): straight **dry channel** warning with the amount. Never reach back into a past month — that money is already spent. A month's paychecks put in about what its bills take out, so the pool does **not** refill itself for a month with earlier bills. That's what the pool target is for (see "Pool target and pool build").
- **Money a top-up adds stays in the pool.** It becomes part of next month's starting pool, so the same gap doesn't come back. Don't hand it back to other channels.
- Bonus paychecks never fund the pool.

### Required pool start
`requiredPoolStart(month)` = the smallest starting pool that keeps the pool ≥ 0 all month. Compute: run Step 4 from `pool = 0` with no top-ups and take `max(0, −lowestBalance)`.
For the worked example: lowest running balance from 0 is −988.25 on Jan 5 → `requiredPoolStart = 98825` ($988.25). The example's $1,420 start is above it, so no gap.
Used for the month-start `poolShort` warning ("Your bills pool is $X short for this month's early bills"), a real risk this month.

### Pool target and pool build (Planner update 5)
Months differ: a month whose first bills come before its first payday needs a bigger starting pool.
- `poolTargetCents = max(requiredPoolStart(m))` for m = this month … +11. Recomputed (and stored) whenever pay schedules, bills or essentials change. Yearly bills stay out (they use their own set-aside). One-off paycheck overrides and unpaid bills are ignored.
- **Pool build, every month (Planner update 7):** `build = max(0, poolTarget − projectedMonthEndPool)`, where `projectedMonthEndPool` is the month's Step 4 run with no build. Builder detail: that run has no timing-gap top-ups (a build from the first paycheck removes the need for them, so counting them would leave the pool short of the target) and no reserve overrides (so the build never undoes the user's override; next month's build makes up the difference). For a full month the projected end equals the start, so this is the same as `poolTarget − poolStart`; it matters in a setup month. The build is spread over that month's (remaining) base paychecks (`ceil` each, the last takes the rest) and added to each one's reserve. It comes out of the remainder **before** the split, so it lowers X. Order of claims on a base paycheck: unpaid-bill catch-up → R (+ carried shortfall) → pool build → X. If a paycheck can't cover its part of the build, that part is simply not built (it isn't carried); next month's build picks it up (confirmed, Planner update 6).
- Month-start warnings: `poolShort` when `poolStartCents < requiredPoolStart(month)`; otherwise the softer `poolBuilding` ("Building your bills pool: $X to go") when `poolStartCents < poolTargetCents`.
- Shown in onboarding step 7 ("Keep about $X set aside for bills") and in the "bills pool" channel sheet.
- Worked example (Jan–Dec 2027): `poolTarget = 142000` ($1,420.00). May and August need it: rent (1st) and car loan (5th) both come before the first Friday payday.

## Setup month (first month, user signs up mid-month)
The engine plans **only the rest of the month** from the sign-up date:
- Paychecks: only paydays **on or after** today. Base vs bonus is still decided by the full calendar month (if today is the 20th of a 5-Friday month, only the Fridays still to come count, and the 5th Friday is still the bonus).
- Bills and debt minimums: only those **due on or after** today.
- Essentials: `essentials × remainingBasePaychecks / baseCount`.
- **Pool build:** the same rule as every month (see "Pool target and pool build"), spread over the **remaining** base paychecks. Sign up Jan 20 2027 with $1,200: projected end without a build = 120000 − 14000 (Insurance) + 43175 (Jan 22) − 9000 (Visa) = 140175 → build 1825, X = 15000, the pool ends at 142000.
- **No catch-up for yearly bills.** Their set-aside formula already spreads any gap over the months left before the due date.
- If the remaining paychecks can't cover remaining bills + pool build: fun pauses first (same order as a timing gap), then dry-channel warnings. The month is marked **"Setup month"** in the UI and doesn't count as a level.
- No remaining base paychecks this month (signed up after the last payday): show a "Your plan starts on <next month 1st>" screen with next month's plan as a preview.
- From the 1st of next month the normal engine runs.

## Step 5 — The waterfall (per base paycheck)
```
P = paycheck amount
reserve = R (+ any timing-gap top-up)
if P < reserve: shortfall = reserve − P; reserve = P → add shortfall to next base paycheck's reserve, warn
X   = P − reserve                 // remainder
fun = floor(X × 0.20)             // fun always gets its 20%, even while filling the pond
Y   = X − fun
toPond = min(Y, pond.target − pond.balance);  Y −= toPond
if any debt has balance > 0:
    extraDebt = floor(Y × 5 / 8)   // = 50% of X when the pond is full
    savings   = Y − extraDebt      // = 30% of X (+ leftover cents)
else:
    extraDebt = 0
    savings   = Y
```
Why fun is never zero: a plan that gives you $0 to enjoy for 2 months gets abandoned. Why 5/8: once the pond is full, `Y` is 80% of X, and 5/8 of 80% = 50%, 3/8 of 80% = 30%.

**Extra debt** goes to the debt with `rank = 1`. If it's more than that debt's remaining balance (after its minimum), the overflow goes to rank 2, and so on. If every debt is paid, overflow → savings.

**Savings** fills savings goals in rank order. Every user has a default goal **"General savings"** (created automatically, no target, always ranked last, can't be deleted) that catches anything left over — this is the "Savings reservoir".

## Step 6 — Debt paid off → rollover
When a debt reaches 0, its minimum payment does **not** leave F. It becomes **rollover**: it stays in the reserve and is paid 100% to the current #1 debt on the old due date. (Classic snowball rollover — keeps payoff fast.) When all debts are paid, rollover ends and F drops; the extra remainder flows through the normal split.

## Step 7 — Bonus paychecks ("bonus wave")
- `bonusRule = 'debt'` (default): the whole paycheck → #1 debt (overflow down the ranks, then savings). If no debts → savings.
- `'savings'`: all → savings.
- `'normal'`: treat as `X = P` (no reserve) and run Step 5.

## Overrides
```ts
interface AllocationOverride {
  paycheckDate: string; scheduleId: string;
  channel: 'reserve'|'pond'|'extraDebt'|'savings'|'fun';
  amountCents: number; absorbFrom: 'fun'|'savings'|'extraDebt'|'pond'; // default 'fun'
  note?: string;   // e.g. "birthday gift for mom"
}
```
- The user sets a channel to an exact amount; the difference comes out of (or goes into) `absorbFrom`.
- Overrides are stored and re-applied after every recalculation. Never silently dropped. If an override becomes impossible (e.g. pay was lowered), keep it, cap the absorbing channel at 0, and show a warning on that paycheck.
- Lowering `reserve` below R is allowed but triggers a re-run of Step 4 and shows any dry-channel warnings.

## Debt projections
Monthly simulation per debt: `interest = ceil(balance × aprBps / 10000 / 12)`, then pay minimum, then extra in rank order, then rollover. Monthly extra = sum of that month's planned `extraDebt` + bonus waves (use real paycheck calendar for the next 36 months, then average). Outputs:
- payoff month for each debt, overall **debt-free date**, total interest
- the same for "snowball" and "avalanche" orders (for the onboarding comparison)
- **Debt impact**: `impactOf(amountCents)` = run once with an extra one-time payment of `amountCents` to #1 today vs baseline → difference in days of the debt-free date and in total interest. Used for "Skip this $40 → debt-free 3 days sooner".
- Cap the simulation at 600 months; if a debt never ends (minimum ≤ interest), flag it "This debt is growing".

## Implementation notes (Builder, M1)
Details the spec left open, as built in `src/lib/engine/`. Items marked ✅ were confirmed or decided by Planner update 3 (approved by Aryan).
- ✅ **Essentials and yearly set-asides per paycheck:** each pay schedule's share is weighted by its share of base income (same as R; each share rounded up, the last schedule takes the rest), then split evenly over that schedule's base paychecks (each part rounded up, the last paycheck takes what's left). Both are part of R and never enter the pool.
- ✅ **Short pay → essentials short:** essentials, then yearly set-asides, come only out of the reserve money a paycheck actually receives (after any catch-up), so a short paycheck never pushes the pool below 0. When essentials get less than planned, that paycheck gets an `essentialsShort` warning: "Essentials short $X this week." (Planner update 4)
- ✅ **Dry channel → unpaid bill:** when a bill can't be covered even after a top-up, the warning shows the missing amount, the pool stops at $0, and the unpaid amount is carried as the **first claim** on the next base paycheck's reserve (before R and any shortfall). That paycheck shows "Catching up $X for <bill>" (`catchingUp` warning) and the catch-up pays the late bill directly; it doesn't stay in the pool (confirmed, Planner update 4). If the paycheck is too small, it pays what it can and the rest waits for the next base paycheck. With no later base paycheck this month, it carries out (`unpaidCarryOut`) to next month's first base paycheck (`EngineInput.unpaidCarryIn`).
- ✅ **Month to month (Planner update 4):** a Step 5 reserve shortfall does **not** carry into next month; only unpaid bills do. The lower pool balance carries the effect on its own. `nextMonthInput(input, plan)` builds next month's input: `poolStartCents` = this month's ending pool, the pond keeps its balance, and `unpaidCarryIn` = `unpaidCarryOut`. (Debt balances and goal savings are updated by Step 6.)
- ✅ **Pool short at month start:** if `poolStartCents < requiredPoolStart(month)`, the month gets a `poolShort` warning: "Your bills pool is $X short for this month's early bills." (Planner update 4)
- ✅ **Low remainder warning:** a base paycheck with X < `LOW_REMAINDER_CENTS` (5000) gets a `smallRemainder` warning; the split still runs.
- **Top-up source:** the latest base paycheck on or before the bill's date, from its remainder X only, taken fun → savings → extra debt → pond.
- **Semimonthly** pay is on the 1st and the 15th. **Monthly** pay uses the anchor's day, clamped to short months.
- ✅ **Extra debt past every balance** (all debts paid this month) flows to savings. **Savings** fill goals with a target in rank order; the default goal (no target) takes the rest.
- **Same-day paychecks** from different schedules are ordered by schedule id.
- **Setup month (`EngineInput.planFromDate`):** a date inside the plan month after the 1st makes it a setup month; on the 1st or in another month it's ignored. Each remaining base paycheck works like a normal one: same R, same essentials and yearly per paycheck (`share × remaining / baseCount`, ceil). Bills, minimums and rollover before the date are left out, so `requiredPoolStart` covers only the rest of the month. `poolTarget` uses the setup month's remaining days for month 0 and full months after. `MonthPlan.setupMonth` and `noBasePaychecksLeft` drive the UI; `nextMonthInput` drops `planFromDate`.
- **Step 6 rollover:** `rolloverCents` = minimums of paid-off debts (balance 0) while any debt remains; paid to active debts in rank order on the old due date (overflowing down the ranks), as one pool debit "<debt> rollover".
- ✅ (Planner update 7 confirmed the debt room, freed-reserve, projection-budget and snowball-order choices below.)
- **Debt room this month:** extra can pay a debt's balance **plus this month's interest** (`ceil(balance × apr / 12)`, as in the projections) minus its minimum and any rollover it receives. Without the interest a debt would never reach exactly $0.
- **Final minimum (Planner update 8):** a debt's minimum this month is `min(minPaymentCents, balance + interest)`, both for its pool debit and for its extra-debt room. (F still counts the full minimum.)
- **`nextMonthInput` balances (Planner update 8):** each debt = balance + one month's interest − the minimum actually paid (if its due date was in the plan; minus any part still unpaid at month end, i.e. in `unpaidCarryOut`; a minimum caught up later in the same month counts as paid) − extra − rollover received, never below 0. Goals get their `savingsTo`. **Yearly bills:** each base paycheck reports `yearlyTo` (its `yearlyCents` filling the yearly bills' monthly amounts in bill order); `nextMonthInput` adds them to each bill's `setAsideCents`, and after the bill's due month resets it to 0 (the bill was paid from it). Worked: $1,200 due March from $0 → 400 / 400 / 400, April starts at 0 and sets aside 100. The app replaces these with real balances when it has them.
- **Overrides:**
  - Applied in the order stored, after the split and any timing-gap top-ups. Setting a channel above its amount takes the difference from `absorbFrom`; if that isn't enough it's capped (absorbing channel at 0), kept, and the paycheck gets an `overrideCapped` warning with the note. Setting it lower gives the difference to `absorbFrom`. Extra debt and savings are routed to debts / goals after overrides.
  - **Reserve override:** the month is planned once without overrides to see what `absorbFrom` holds, then again with the reserve change, so Step 4 re-runs (top-ups, dry-channel warnings, catch-ups follow). Raising is capped at what `absorbFrom` held; lowering can't go below catch-up + essentials + yearly (money that never enters the pool). Money freed by lowering the reserve is not available to timing-gap top-ups (otherwise a top-up would undo the override). On a bonus paycheck a reserve override can't apply (warning, applied 0).
  - An override whose paycheck doesn't exist this month is kept and returned in `unmatchedOverrides`.
- **Debt projections** (`projections.ts`):
  - Debt money per month = all debts' minimums (paid-off debts' minimums keep flowing as rollover) + that month's planned extra debt + bonus waves. The 36 calendar months come from chained `planMonth` runs with debts kept as today (pond, pool and goals carry forward); after that, their average (floor).
  - Each month: interest (ceil), then minimums, then the rest to debts in order (ranked = user's ranks; snowball = smallest balance today; avalanche = highest APR; ties by rank).
  - **Debt-free date:** the payoff month; the day = `ceil(daysInMonth × moneyUsed / moneyAvailable)` that month (min 1). This makes `impactOf` show days instead of whole months. ✅ Approved for calculations (Planner update 7); the UI shows the date as month + year and days only for impact deltas (docs/04).
  - `growing` = minimum ≤ this month's interest ("This debt is growing"). 600-month cap → `payoffMonth` / `debtFreeDate` null.
  - Worked example (pond full, start $1,420): Visa paid Apr 2027, car loan Mar 2028, debt-free 2028-03-28, total interest $749.75. `impactOf($40)` = 1 day sooner, $4.90 interest saved.

## Worked example (must pass as a unit test)
Weekly pay **$700.00** on Fridays. Month: **January 2027** (Fridays: 1, 8, 15, 22, 29 → 4 base + 1 bonus).

| Item | Amount | Due |
|---|---|---|
| Rent | 1,100.00 | 1st |
| Car loan minimum | 320.00 | 5th |
| Netflix | 17.00 | 10th |
| Phone | 60.00 | 15th |
| Insurance | 140.00 | 20th |
| Visa minimum | 90.00 | 25th |
| Groceries (essential) | 400.00 | spread |

- `F = 212700` cents → `R = ceil(212700 / 4) = 53175` ($531.75)
- Essentials per paycheck = `40000 / 4 = 10000`
- Pool starts at `142000` ($1,420.00 = `poolTarget`, the steady state). Cash flow: Jan 1 → 751.75 · Jan 5 → 431.75 (lowest) · Jan 8 → 863.50 · Jan 10 → 846.50 · Jan 15 → 1,218.25 · Jan 20 → 1,078.25 · Jan 22 → 1,510.00 · Jan 25 → 1,420.00. Never negative → no timing gap. Ends at $1,420, so no pool build is needed.
- Remainder `X = 70000 − 53175 = 16825` ($168.25)

**While the pond fills** (pond starts at $0, target $1,000):
`fun = 3365` · `Y = 13460` → all to pond. Pond full after 7 full paychecks (94220) + 5780 on the 8th.

**Once the pond is full**, every base paycheck:
| Channel | Cents | $ |
|---|---|---|
| Bills reserve | 53175 | 531.75 |
| Extra debt (→ #1) | 8412 | 84.12 |
| Savings | 5048 | 50.48 |
| Fun | 3365 | 33.65 |
| **Total** | **70000** | **700.00** |

Jan 29 (5th Friday) = bonus wave → $700.00 to #1 debt.

## Second example: building the pool (must pass as a unit test)
Same inputs, but the pool starts at **$1,200.00** (`120000`), below `poolTarget = 142000`.
- Gap `142000 − 120000 = 22000` over 4 base paychecks → **`5500` each**, added to the reserve: `53175 + 5500 = 58675`
- `X = 70000 − 58675 = 11325` ($113.25) per base paycheck in January 2027
- Month-start warning: "Building your bills pool: $220.00 to go" (not "pool short": $1,200 ≥ `requiredPoolStart` 98825)
- The pool ends January at `142000` ($1,420.00); from February it's the steady state above

**Once the pond is full**, every January base paycheck:
| Channel | Cents | $ |
|---|---|---|
| Bills reserve (incl. pool build 5500) | 58675 | 586.75 |
| Extra debt (→ #1) | 5662 | 56.62 |
| Savings | 3398 | 33.98 |
| Fun | 2265 | 22.65 |
| **Total** | **70000** | **700.00** |

(`fun = floor(11325 × 20%) = 2265`, `Y = 9060`, `extra debt = floor(9060 × 5/8) = 5662`, `savings = 3398`.)

Also tested: starting at exactly $988.25, January builds `10794 × 3 + 10793` and February 2027 (needs $1,100.00) doesn't open short.

## Test checklist
- [x] Worked example above, to the cent (pool start $1,420)
- [x] Second example "Building the pool" (start $1,200): 5500 per base paycheck, X = 11325, pool ends Jan at 142000
- [x] 5-Friday month, 4-Friday month, biweekly with 3 paydays, semimonthly, monthly
- [x] Paycheck override lower than R → shortfall carried, warning
- [x] Timing gap (rent due before first payday, pool too small) → top-up from fun first
- [x] Unpaid bill (pool too small for rent) → pool 0, unpaid carried, next paycheck's reserve = R + unpaid
- [x] Short pay → essentials short warning; catch-up taking the whole paycheck → essentials short warning
- [x] Next month's `poolStartCents` = this month's ending pool; `poolShort` warning when below `requiredPoolStart`
- [x] `poolTarget` for the worked example (Jan–Dec 2027) = 142000; recomputes when a bill is added; yearly bills don't change it
- [x] Start at $988.25 → January builds toward the target, so February 2027 doesn't open short
- [x] Debt paid mid-month → overflow to #2, rollover next month
- [x] No debts → 80/20 savings/fun
- [x] Allocation override with note survives a recalculation
- [x] Yearly bill set-aside: $1,200 due in 3 months, $0 saved → $400/month for 3 months, then $100/month
- [x] Adding a yearly bill does not change `requiredPoolStart` (worked example stays 98825)
- [x] Weekly/biweekly bills debit the pool on dates generated from `anchorDate`
- [x] Debt that never ends (min ≤ interest) is flagged
- [x] Property test: for every paycheck, sum of channels == P exactly
- [x] `requiredPoolStart` for the worked example == 98825
- [x] Gap before the month's first payday → dry-channel warning, no reach-back
- [x] Timing-gap top-up takes fun to 0 with a reason; extra stays in pool at month end
- [x] Setup month: sign up on Jan 20 2027 (worked example) → plans Jan 22 & 29 only; Jan 29 still the bonus wave; catch-up for Feb's required pool start
- [x] Weekly bill equivalent rounds up (e.g. $10.00 weekly → `ceil(1000 × 52 / 12)` = 4334)
- [x] Default "General savings" goal receives savings when no other goals
