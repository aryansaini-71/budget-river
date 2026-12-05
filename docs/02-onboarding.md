# 02 — Onboarding

Goal: sign-up → first river in under 5 minutes. Every step after sign-in can be skipped and finished later from Settings; the river shows "Unfinished setup" until income + fixed expenses exist.

## Flow

```
Sign in
  └─ 1. Upload last month's statement (optional)  ──skip──┐
        └─ 2. "Here's your last month" report             │
  ┌──────────────────────────────────────────────────────┘
  3. Income
  4. Fixed expenses
  5. Accounts & cards
  6. Debts (+ drag to order)
  7. Starting balance + safety pond
  8. First river 🎉
```

If a statement was uploaded, steps 3–6 open **pre-filled** with what the AI found. The user only confirms, edits or deletes. Each pre-filled item shows a small "found in statement" tag.

## Step details

### 0. Sign in
- Supabase Auth: email magic link + Google. No passwords in v1.
- Create `profiles` row: display name, currency (CAD), timezone (from browser).

### 1. Upload statement (optional)
- Accept 1–3 PDFs (one month per account is ideal). Max 10 MB each.
- Copy: "We read it, pull out the transactions, then delete the file. We never keep your statement."
- Processing → `05-statement-import.md`.
- Buttons: **Upload** / **Skip, I'll type it**.

### 2. Last-month report
Shown only if a statement was uploaded. One scrollable card stack:
1. Money in vs money out for the month.
2. Top 3 spending categories.
3. **Leaks found**: recurring charges, delivery apps, bank fees, interest charges — with $ total per month and per year ("$48/month → $576/year").
4. One line: "If half of this went to your Visa, you'd be debt-free X months sooner." (Uses engine debt simulation; only if debts were detected.)
CTA: **Build my plan →**

### 3. Income
Fields:
- Take-home amount per paycheck (after tax) — `amount_cents`
- Frequency: weekly / bi-weekly / semi-monthly / monthly
- Semi-monthly only (required): "1st & 15th" or "15th & last day of the month" — `semimonthly_pattern` `1_15` | `15_last`. Pre-filled from the statement import
- Next payday (date). Monthly and semi-monthly paydays that land on a Saturday or Sunday are paid the Friday before; weekly and bi-weekly follow this date
- One paycheck paid on another day (e.g. a holiday)? Fixed later on the paycheck with **"Paid on a different day?"** (a paycheck override with a new date); no holiday calendar in v1
- Which account it lands in (optional; links to step 5)
- "Do you have a second income?" → add another (v1 supports multiple pay schedules)

Pre-fill: repeated deposits with the same description, ~same amount, regular interval.

### 4. Fixed expenses
List of rows: name · amount · due day · frequency (monthly / weekly / bi-weekly / yearly) · paid from (account, optional) · category.
- Quick-add chips: Rent, Phone, Internet, Insurance, Gym, Transit pass, Streaming.
- Yearly bills are converted to a monthly set-aside by the engine (`03`). For a yearly bill, also ask the **due month** and "Saved anything toward it already?" (default $0) → `set_aside_cents`.
- Weekly and bi-weekly bills ask "When is the next one due?" (a date) instead of a due day → `anchor_date`.

Pre-fill: same merchant + same amount (±5%) in consecutive months, or known subscription merchants.

**Everyday essentials** (second section on the same screen): groceries, gas, transit, pharmacy — one monthly estimate each. These aren't bills with a due date; the engine spreads them evenly across paychecks (`03`, Step 3). Pre-fill: the statement's monthly total for grocery / gas / transit categories, rounded up to the nearest $10.

### 5. Accounts & cards
Rows: nickname · bank · type · last 4 (optional).
Types: `chequing`, `savings`, `credit_card`, `line_of_credit`, `cash`.
- **Never** ask for or accept full account/card numbers. Validate: last 4 must be exactly 4 digits.
- If type is `credit_card` or `line_of_credit`, expand inline: current balance, interest rate (APR %), credit limit, payment due day, minimum payment. **These rows automatically create a linked debt in step 6** (no double entry).

Why we need card type: credit card purchases aren't money gone yet — they become part of the card's bill. Line of credit and credit cards are debts.

### 6. Debts
Rows: name · type (credit card / car loan / student loan / personal loan / line of credit / other) · balance · APR % · minimum monthly payment · due day.
- Linked card debts from step 5 already appear here.
- **Drag handles to set payoff order.** Helper chips under the list:
  - "Smallest balance first" (snowball) — reorders for them
  - "Highest interest first" (avalanche) — reorders for them
  - Shows: total interest + debt-free date for current order vs the other option.

### 7. Starting balance + safety pond
- "How much is in your chequing right now?" (context only)
- "How much of that is already set aside for upcoming bills?" → seeds the bills pool (`poolStartCents`). Pre-fill with `min(chequing, poolTargetCents)` and explain: "Keep about $X set aside for bills." (X = `poolTargetCents`, the highest early-month need over the next 12 months.) Each month's pool build catches up the rest (see `03`, Pool target and pool build).
- "Do you already have emergency savings?" → seeds the safety pond. Default target $1,000 (editable).

### 8. First river
Run the engine for the current month, render the river (`04`), confetti-free but satisfying fill animation. Show 3 numbers: next payday, safe-to-spend this week, debt-free date.

## As built (M2, Builder)
- Routes `/onboarding/income`, `/expenses`, `/accounts`, `/debts`, `/start`; `/onboarding` resumes at `profiles.onboarding_step` (3–7; 8 = finished). Every step has **Back** and **Skip for now**; until step 7 is saved, /river shows "Unfinished setup".
- Forms: react-hook-form + the Zod schemas in `src/lib/onboarding/schemas.ts`; the server actions validate again with the same schemas.
- Step 5: a card or line of credit creates (or updates) its linked debt. Changing a balance that already exists (debt, yearly set-aside, pond) is saved through `correct_balance`, so it leaves a `balance_correction` movement with the note "Set during setup".
- Step 6: the comparison runs the engine in the browser on the **saved** debts (new rows count after Continue).
- Step 7 saves `profiles.pool_start_cents` and, the first time, `plan_start_date` = today (user's timezone) → the setup month; chequing is not stored. "Bills bigger than income" uses F vs average monthly income (weekly × 52/12, biweekly × 26/12, semi-monthly × 2).
- Not built yet: "which account it lands in" / "paid from" selects, bill categories, steps 1–2 (statement import, M4).

## Validation rules
- Amounts > 0 and < $1,000,000.
- APR 0–60%.
- Due day 1–31 (if > days in month, engine uses last day of month).
- If total fixed expenses + debt minimums > monthly income → show a warning before the first river: "Your bills are bigger than your income by $X/month." The river still renders with a dry channel; no hard block.

## Edge cases
- Statement for a credit card (no income deposits): only fill expenses/debts.
- User skips everything: river shows an empty riverbed with "Add your income to fill the river."
- Pay frequency semi-monthly: treated as 2 base paychecks/month, never a bonus wave, even when a weekend move pulls a payday into the previous month.
