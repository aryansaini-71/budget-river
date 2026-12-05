# 06 — Data model (Supabase Postgres)

Conventions:
- Every table: `id uuid pk default gen_random_uuid()`, `user_id uuid not null references auth.users on delete cascade`, `created_at timestamptz default now()`, `updated_at timestamptz`.
- Money: `bigint` cents, suffix `_cents`. Rates: `int` basis points, suffix `_bps`.
- **RLS on every table**: `using (user_id = auth.uid())` and `with check (user_id = auth.uid())` for select/insert/update/delete. Index every `user_id`.
- Migrations in `supabase/migrations/`, one per change. Never edit an applied migration.

## Tables

### profiles
| column | type | notes |
|---|---|---|
| user_id | uuid pk | = auth.users.id |
| display_name | text | |
| currency | text | default 'CAD' |
| timezone | text | e.g. 'America/Edmonton' |
| pond_target_cents | bigint | default 100000 |
| bonus_rule | text | 'debt' \| 'savings' \| 'normal', default 'debt' |
| plan_start_date | date null | the day the plan starts (onboarding finished); its month is the setup month |
| pool_start_cents | bigint null | step 7 "already set aside for upcoming bills": the bills pool on plan_start_date |
| onboarding_step | int | resume point |

### accounts
| nickname | text | "Main chequing" |
| bank | text | "RBC" |
| type | text | chequing \| savings \| credit_card \| line_of_credit \| cash |
| last4 | char(4) null | check `last4 ~ '^\d{4}$'` |
| credit_limit_cents | bigint null | cards / LOC only |
| archived | bool | |

### pay_schedules
| name | text | "Amazon" |
| amount_cents | bigint | take-home |
| frequency | text | weekly \| biweekly \| semimonthly \| monthly |
| anchor_date | date | a known payday |
| semimonthly_pattern | text null | `1_15` | `15_last`; required when frequency = semimonthly, null otherwise (check) |
| account_id | uuid null fk accounts | |
| active | bool | |

### paycheck_overrides
| schedule_id | uuid fk | |
| pay_date | date | the **normal** payday (before any weekend move); unique (schedule_id, pay_date) |
| amount_cents | bigint null | a different amount; null = the schedule's amount |
| new_date | date null | "Paid on a different day?": when the money arrives; within 31 days of pay_date. Check: amount_cents or new_date is set |
| received | bool | "Mark as received" |

### bills
| name | text | |
| amount_cents | bigint | |
| frequency | text | monthly \| weekly \| biweekly \| yearly |
| due_day | smallint null | 1–31; monthly + yearly bills |
| due_month | smallint null | yearly bills only |
| anchor_date | date null | weekly + biweekly bills: a known due date. Check: `anchor_date is not null` when frequency is weekly/biweekly |
| set_aside_cents | bigint | default 0; yearly bills only — money saved toward it; changed only by `movements` |
| category | text | |
| account_id | uuid null fk | |
| source | text | 'manual' \| 'statement' |

### essentials
| name | text | "Groceries" |
| monthly_cents | bigint | |

### debts
| name | text | |
| kind | text | credit_card \| car_loan \| student_loan \| personal_loan \| line_of_credit \| other |
| account_id | uuid null fk | set when created from a card in onboarding step 5 |
| original_balance_cents | bigint | for the health bar |
| balance_cents | bigint | current; changed only by `movements` |
| apr_bps | int | |
| min_payment_cents | bigint | |
| due_day | smallint | |
| rank | int | payoff order, unique per user (deferrable) |
| paid_off_at | date null | |

### savings_goals
| name | text | |
| target_cents | bigint null | null = no target (the default goal) |
| saved_cents | bigint | changed only by `movements` |
| rank | int | |
| target_date | date null | |
| is_default | bool | true for the auto-created "General savings" goal; one per user (partial unique index); always ranked last; can't be deleted |

### pond
One row per user: `balance_cents bigint` (changed only by `movements`).

### movements
**What actually happened** — the "done" side of planned vs done. Every balance change goes through here.
| column | type | notes |
|---|---|---|
| date | date | |
| kind | text | `paycheck_received` \| `bill_paid` \| `debt_payment` \| `to_bill_set_aside` \| `to_savings` \| `to_pond` \| `from_pond` \| `from_savings` \| `balance_correction` |
| amount_cents | bigint | positive; `kind` gives the direction. Exception: `balance_correction` stores the signed difference new − old (positive = balance went up, negative = went down, never 0) |
| balance_after_cents | bigint null | `balance_correction` rows only (required there, null elsewhere): the balance after the correction, for the audit trail |
| schedule_id / pay_date | uuid null / date null | the paycheck it belongs to (planned allocation it fulfils) |
| bill_id | uuid null fk bills | |
| debt_id | uuid null fk debts | |
| goal_id | uuid null fk savings_goals | |
| channel | text null | reserve \| pond \| extraDebt \| savings \| fun — for planned-vs-done |
| note | text null | |
| source | text | `manual` \| `import` \| `sync` (later) |

Rules:
- Insert a movement **and** update the matching balance (`debts.balance_cents`, `pond.balance_cents`, `savings_goals.saved_cents`, `bills.set_aside_cents`) **in one database transaction** (a Postgres function called via RPC). Never update those balances any other way.
- `balance_correction` is for when the real balance differs (interest, card purchases): user taps "Update balance" and enters what their statement says; `correct_balance` takes the **new** balance and stores the signed difference (new − old) plus `balance_after_cents`. No change → no movement. A debt hitting 0 sets `paid_off_at`.
- Yearly bills: each paycheck's set-aside is a `to_bill_set_aside` movement (raises `bills.set_aside_cents`); paying the bill is a `bill_paid` movement that takes the amount out of `set_aside_cents` (back to 0 when fully paid).
- UI actions that create movements (M3): **Mark paycheck received**, **Mark bill paid**, **Mark debt payment sent** (pre-filled with the planned amount), **Move to savings / pond**. One-tap "Mark all as done for this paycheck".

### month_plans
Snapshot of engine output for a month (so history doesn't change when settings change).
| year | smallint | |
| month | smallint | unique (user_id, year, month) |
| engine_version | text | |
| input_json | jsonb | the EngineInput used |
| output_json | jsonb | full engine output |
| status | text | 'active' \| 'complete' |

Current month is recomputed on every relevant change; on month end the row is frozen (`status = 'complete'`).

As built (M2 part C): `src/lib/plan/recompute.ts` loads the user's rows, `buildEngineInput` maps them (pure, tested), and `planThrough` plans from the month after the latest saved plan up to the current month (in the user's timezone): that month starts with the saved plan's ending bills pool and unpaid bills (`nextMonthInput`). With no saved plan it starts in the month of `profiles.plan_start_date` (setup month, `planFromDate`) with `profiles.pool_start_cents`. Debts, goals, the pond and yearly set-asides always come from the tables (real balances). Months in between are saved as `complete`, the current month as `active`, and older `active` rows are frozen. At most 24 months are chained. `engine_version` = `ENGINE_VERSION` in recompute.ts.

### allocation_overrides
| pay_date | date | |
| schedule_id | uuid fk | |
| channel | text | reserve \| pond \| extraDebt \| savings \| fun |
| amount_cents | bigint | |
| absorb_from | text | default 'fun' |
| note | text null | |

### transactions
| account_id | uuid null fk | |
| date | date | |
| description | text | raw merchant text (redacted) |
| merchant_key | text | normalized for grouping |
| amount_cents | bigint | + in / − out |
| category | text | |
| note | text null | |
| source | text | 'import' \| 'manual' |
| import_id | uuid null fk imports | |
| dedupe_hash | text | unique (user_id, dedupe_hash) |

### imports
Metadata only — **no file, no raw text**.
| bank | text null | |
| period_start / period_end | date | |
| tx_count | int | |
| balance_check_ok | bool | |
| status | text | processing \| needs_review \| done \| failed |

### recurring_merchants
| merchant_key | text | |
| kind | text | subscription \| income \| bill \| debt_payment |
| avg_amount_cents | bigint | |
| interval_days | int | |
| status | text | detected \| kept \| cancel_reminder \| dismissed |

### category_limits
| category | text | unique (user_id, category) |
| monthly_cents | bigint | |

### challenges / user_challenges
`challenges` is a global, read-only table (no user_id; RLS: select for authenticated). `user_challenges`: `challenge_id, starts_on, ends_on, status (active|won|lost)`.

## As built (M2, Builder)
- **Grants:** since Supabase's 2026 change, new tables aren't exposed to the Data API automatically. Each migration grants `authenticated` exactly what it needs, next to the table's RLS. `anon` gets nothing. `service_role` only has write access to `challenges`.
  - **Found when the migrations were first applied:** the dev project still had Supabase's *old* default privileges (`ALL` on new tables to `anon`, `authenticated` and `service_role`), which silently undid the column-level grants: a user could edit their own balances directly. Migration `least_privilege_grants` revokes those defaults (tables, sequences, functions in `public`), revokes everything on existing tables and re-adds only the explicit grants. Tests cover it (anon gets `42501` on every table; direct balance updates get `42501`). The production project must get the same migration.
- **Advisors** (`supabase db advisors --remote`, 2026-12-04): no performance warnings. Two accepted security warnings: `apply_movement` and `correct_balance` are `SECURITY DEFINER` and callable by signed-in users, on purpose, since they're the only way balances change. One for Aryan: leaked-password protection is off (an Auth setting; matters only if passwords are ever used, and we use magic links).
- **Balances only through movements:** `debts.balance_cents`, `savings_goals.saved_cents`, `bills.set_aside_cents` and `pond.balance_cents` can be set on insert, but `authenticated` has no UPDATE grant on them (column-level grants). They change only through two RPCs, which insert the movement and update the balance in one transaction:
  - `apply_movement(kind, amount, date, debt/goal/bill/schedule ids, channel, pay_date, note, source)`: every kind except `balance_correction`. `from_pond` / `from_savings` can't go below 0. `debt_payment` floors at 0 and sets `paid_off_at`.
  - `correct_balance(target, id, new_balance, date, note)` ("Update balance"): stores the **signed** difference as `balance_correction` (the one exception to "amount always positive"), sets or clears `paid_off_at`.
  - Both are `SECURITY DEFINER` (they skip RLS) with `search_path = ''` and schema-qualified names, check `auth.uid()` and that every referenced row (bill, debt, goal; the pond is always the caller's) is the caller's, and are executable by `authenticated` only (`revoke … from public, anon`). `tests/db` checks all of this, including the catalog settings and that B calling them with A's ids fails and changes nothing.
- **`movements`:** users can only read; rows are written by the RPCs.
- **Cross-user references:** FKs between user tables are composite `(x_id, user_id)`, so a row can't point at another user's account, schedule, bill, debt, goal or import.
- **Sign-up:** a trigger (`private.handle_new_user`) creates the profile, the pond row and the default "General savings" goal (`rank 1000000`). Users can't insert or delete a default goal.
- **`reorder_debts(ids[])`:** sets ranks in one statement (the unique rank is deferrable).

## Account deletion
"Delete account" in Me → server action using the service role deletes `auth.users` row; `on delete cascade` removes everything. No soft delete for user data.

## RLS test (required for every table)
As a Vitest integration test against the hosted dev project (no Docker, so no local pgTAP — see DECISIONS 2026-12-03): create throwaway users A and B, insert a row as A, assert B can't select/update/delete it.
