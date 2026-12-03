# 04 — River UI

Phone-first (design at 390 × 844). Bottom tab bar with 4 tabs: **River · Debts · Spending · Me**.

## Visual language
- The river runs **top to bottom**. Paycheck enters at the top, splits into channels, channels end in pools.
- Channels (left → right): **Bills** · **Debt** · **Savings** · **Fun**. Safety pond appears as a side pool off the Savings channel until it's full, then shrinks to a small "✓ Pond full" badge.
- Channel width ∝ monthly planned amount. Pool fill height ∝ (funded so far ÷ planned this month).
- Water colour: one blue ramp. Leaks (subscriptions) = small red drips on the channel they come from. Dry channel = sandy/grey bed with a crack pattern.
- Each month is a **level**: "January — Level 3". Completing a month (all bills paid, no dry channel) = level complete.
- Motion: water fill animates on payday and when a paycheck is confirmed (≤ 600 ms, ease-out). Respect `prefers-reduced-motion` — swap to instant fills.
- Render the river as **SVG** (paths + rects) driven by engine output; no canvas/WebGL in v1.

## Screens

### River (home)
Top → bottom:
1. Header: month + level, small avatar.
2. **Next payday card**: "Friday · $700.00 → Bills 531.75 · Debt 84.12 · Save 50.48 · Fun 33.65". Tap → paycheck detail.
3. **The river** (≈ 55% of screen height).
4. Three stat chips: **Safe to spend this week** (fun left) · **Debt-free date** · **Saved this month**.
   - **Debt-free date is shown as month + year** ("Mar 2028"), never a day. Days appear only for impact deltas ("1 day sooner"). The engine's day is for calculations only (Planner update 7).
5. Alerts strip (only if any): dry channel, category over limit, new leak found.

Tap a channel → channel sheet (bottom sheet): planned vs done this month, upcoming items, overrides with notes.

### Paycheck detail
- List of this month's paychecks; bonus wave marked with a 🌊 badge.
- For each: amount (editable — "This week was different"), the 5 allocations, each editable.
- Editing an allocation opens: amount · "take the difference from" (fun default) · note field.
- "Mark as received" button (v1 manual; later from bank sync/import).

### Debts
- Cards in rank order with drag handle; each card: name, balance, APR, health bar (balance ÷ original), payoff month.
- Top: overall debt-free date + total interest left.
- Toggle chips: Snowball / Avalanche / My order — shows the date difference before applying.
- Paid-off debts move to a "Defeated" section with the date.

### Spending
- This month's fun + essentials spending by category (bars), with category limits as markers.
- **Import statement** button → `05` flow.
- **Leaks** list: detected subscriptions with monthly + yearly cost and "Still using it?" (Keep / Cancel reminder).
- **Challenges**: 1 active at a time. Examples: "No takeout this week", "Under $40 fun this week", "Cancel one leak". Completing one gives a small river effect (golden ripple) — no XP system in v1.
- Every spending row shows debt impact on long-press: "Skipping this would have made you debt-free 2 days sooner."

### Month complete
Full-screen summary when a month ends: money in, bills paid, debt cut, saved, leaks found, challenge results, "Level 4 starts" → river refills.

### Me
Profile, income, fixed expenses, essentials, accounts & cards, pond target, bonus-wave rule, export data (JSON/CSV), delete account (hard delete, see `06`).

## Components (build in this order)
1. `<River>` (pure SVG, props = engine output)
2. `<PaycheckCard>`, `<AllocationRow>`, `<OverrideSheet>`
3. `<DebtCard>` with drag (use `@dnd-kit`)
4. `<SwipeCard>` for import confirmation (shared with `05`)
5. `<StatChip>`, `<AlertStrip>`, `<BottomSheet>`

## Accessibility
- Every river element has a text equivalent: the channel sheet is the accessible version of the river. The SVG gets `role="img"` + a summary like "Bills 80% funded, Debt 60%, Savings 40%, Fun 100%".
- Don't rely on colour alone: dry channel also shows an icon + label.
- Tap targets ≥ 44px. Amount inputs use `inputmode="decimal"`.

## Empty / error states
- No income yet → empty riverbed + "Add your income to fill the river".
- Engine warnings → shown in the Alerts strip and on the specific paycheck/channel.
