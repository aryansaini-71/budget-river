# 01 — Product

## One-line pitch
Tell it what you earn, what you owe and what you must pay — it tells you exactly where every paycheck goes this month, and shows it as a river you can watch fill up.

## Problem
- Debt feels endless; people can't see it shrinking.
- Paychecks disappear before the next payday.
- Existing apps are either paid ($10–15/month), US-focused, look backwards at spending instead of forwards at the next paycheck, or are games that aren't connected to real money.

## Users
- **Primary:** young workers paid weekly or bi-weekly, with some debt (credit card, car loan, student loan), who want a plan, not a spreadsheet.
- **Also:** the author, using it long-term with real numbers.
- Public sign-up, free.

## Core ideas (decided)
| Decision | Choice |
|---|---|
| Main purpose | A clear plan for upcoming pay |
| Plan period | **Monthly** plan; paychecks arrive **weekly / bi-weekly / semi-monthly / monthly** and fill the month |
| Pay amount | Same every week by default; user can edit a specific week |
| Who decides the split | **The site decides** (waterfall, see `03`). User can override any amount and add a note |
| Split | Bills + essentials + debt minimums first → then the remainder: **20% fun always**, the other 80% fills a $1,000 safety pond, then splits **50% extra debt / 30% savings** (of the remainder). See `03` |
| Debt order | **User drags debts into order**; extra payments go to #1 |
| Extra paycheck months (5th weekly / 3rd bi-weekly) | "Bonus wave" → all to #1 debt (or savings if no debt). User can change |
| Data in | Manual setup + **PDF statement upload with AI extraction**. No bank sync in v1 |
| Visual | **River** — each month is one level |
| Platform | Phone-first website, installable as a PWA |

## Feature list

### MVP (v1)
1. **Account + onboarding** (`02`): statement upload (optional) → last-month report → income → fixed expenses → accounts & cards → debts → first river.
2. **Money engine** (`03`): monthly plan, per-paycheck waterfall, bonus wave, overrides with notes.
3. **River home screen** (`04`): this month's river, channel levels, next payday, "safe to spend" in fun channel.
4. **Debts**: list, drag to reorder, payoff date per debt, overall debt-free date.
5. **Statement import** (`05`): PDF → AI → swipe-to-confirm cards → transactions saved. Text PDFs only (no scans) in v1.
5b. **Mark as done**: mark paychecks received, bills paid, debt payments sent, savings moved — balances update from these (`06`, movements).
6. **Wasted-money report**: top leaks from a statement (delivery, subscriptions, fees).
7. **Spend less**:
   - Category limits + alerts (e.g. eating out $80/month)
   - Subscription detection ("leaks" in the river)
   - Challenges (e.g. "No takeout this week")
   - Debt impact ("skip this $40 → debt-free 3 days sooner")
8. **Month complete** screen: what went where, debt cut, saved, leaks found.

### Later (v2+)
- Bank sync (Plaid or Stripe Financial Connections — see `07`)
- CSV import
- Push notifications on payday
- Shared household budgets
- Custom split percentages / presets (current default is fixed 50/30/20)
- Other visual themes (tree, city)

### Explicitly out of scope
- Investing advice, credit score, taxes
- Moving money / payments
- Native iOS/Android apps

## Success for v1
- The author runs his real December/January budget in it for 2 full months.
- A new user can go from sign-up to first river in **under 5 minutes** with a statement, under 8 without.
- Engine math matches a hand-checked spreadsheet to the cent for the worked example in `03`.

## Open questions
None. Product name decided: **BudgetRiver**. The 50/30/20 split does not adapt to small remainders in v1 (a warning is shown) — see DECISIONS.
