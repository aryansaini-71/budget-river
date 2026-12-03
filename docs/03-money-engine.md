# 03 — Money engine

**This file is the source of truth for every number the app shows.** The engine lives in `src/lib/engine/` as pure, deterministic TypeScript functions. All money is integer cents. All rounding is `floor`, and leftover cents go to **savings** (or to the #1 debt if a rule says "all to debt").

## Inputs
```ts
type Frequency = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly';

interface EngineInput {
  month: { year: number; month: number };          // plan month, 1–12
  paySchedules: { id; amountCents; frequency: Frequency; anchorDate: string }[];
  paycheckOverrides: { date: string; scheduleId; amountCents }[];  // user edited a week
  bills: { id; name; amountCents; frequency: 'monthly'|'weekly'|'biweekly'|'yearly'; dueDay: number }[];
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
- Generate every payday in the month from each schedule's `anchorDate` + frequency. Apply `paycheckOverrides`.
- **Base count** per schedule: weekly 4 · biweekly 2 · semimonthly 2 · monthly 1.
- Paydays beyond the base count in a month are **bonus paychecks** (the later ones). Semimonthly and monthly never have bonus paychecks.

## Step 2 — Fixed monthly need (F)
Monthly equivalents:
- monthly bill → amount
- weekly bill → `amount × 52 / 12`
- biweekly bill → `amount × 26 / 12`
- yearly bill → `amount / 12` (a "sinking fund")
- essentials → monthlyCents
- each debt with balance > 0 → its minimum payment (+ any **rollover**, see Step 6)

`F = Σ bills + Σ essentials + Σ debt minimums (+ rollover)`

## Step 3 — Bills reserve per base paycheck (R)
One pay schedule: `R = ceil(F / baseCount)`.

Several pay schedules: each carries a share of F in proportion to its base monthly income.
`baseIncome_i = amount_i × baseCount_i`, `share_i = baseIncome_i / Σ baseIncome`, `R_i = ceil(F × share_i / baseCount_i)`.

Each base paycheck sends R into the **bills pool**. Essentials are drawn from the pool evenly on each base payday (`essentials / baseCount`) — that money moves to the "Essentials" channel for spending. Bills and debt minimums are paid out of the pool on their due date.

## Step 4 — Cash-flow check (timing)
Simulate the month day by day. Order within a day: paycheck credits first, then bill debits.
- `pool = poolStartCents`
- on each base payday: `pool += R − essentialsPerPaycheck`
- on each due date: `pool −= bill`
- If `pool` would go below 0 on any day → **timing gap** of `g` cents. Fix it by moving `g` into the reserve of the latest base paycheck before that date, taken from that paycheck's remainder in this order: **fun → savings → extra debt → pond**. If that's not enough, show a **dry channel** warning: "You're short $X for <bill> on <date>."
- Bonus paychecks never fund the pool.

## Step 5 — The waterfall (per base paycheck)
```
P = paycheck amount
reserve = R (+ any timing-gap top-up)
if P < reserve: reserve = P, shortfall = reserve − P → add to next base paycheck's reserve, warn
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

**Savings** fills savings goals in rank order; with no goals, it goes to a general "Savings reservoir".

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
Monthly simulation per debt: `interest = floor(balance × aprBps / 10000 / 12)`, then pay minimum, then extra in rank order, then rollover. Monthly extra = sum of that month's planned `extraDebt` + bonus waves (use real paycheck calendar for the next 36 months, then average). Outputs:
- payoff month for each debt, overall **debt-free date**, total interest
- the same for "snowball" and "avalanche" orders (for the onboarding comparison)
- **Debt impact**: `impactOf(amountCents)` = run once with an extra one-time payment of `amountCents` to #1 today vs baseline → difference in days of the debt-free date and in total interest. Used for "Skip this $40 → debt-free 3 days sooner".
- Cap the simulation at 600 months; if a debt never ends (minimum ≤ interest), flag it "This debt is growing".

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
- Pool starts at `120000` ($1,200). Cash flow: Jan 1 → 531.75 · Jan 5 → 211.75 (lowest) · Jan 8 → 643.50 · Jan 10 → 626.50 · Jan 15 → 998.25 · Jan 20 → 858.25 · Jan 22 → 1,290.00 · Jan 25 → 1,200.00. Never negative → no timing gap. Ends at $1,200 — ready for Feb 1 rent.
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

## Test checklist
- [ ] Worked example above, to the cent
- [ ] 5-Friday month, 4-Friday month, biweekly with 3 paydays, semimonthly, monthly
- [ ] Paycheck override lower than R → shortfall carried, warning
- [ ] Timing gap (rent due before first payday, pool too small) → top-up from fun first
- [ ] Debt paid mid-month → overflow to #2, rollover next month
- [ ] No debts → 80/20 savings/fun
- [ ] Allocation override with note survives a recalculation
- [ ] Yearly bill → monthly sinking fund
- [ ] Debt that never ends (min ≤ interest) is flagged
- [ ] Property test: for every paycheck, sum of channels == P exactly
