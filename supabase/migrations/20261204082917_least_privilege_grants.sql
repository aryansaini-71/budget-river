-- M2 fix: least-privilege grants.
-- This project still had Supabase's old default privileges, which give anon,
-- authenticated and service_role ALL on every new public table. A table-level
-- UPDATE grant overrides the column-level grants that keep balance columns
-- movement-only (found by tests/db/rls.test.ts). RLS kept users to their own
-- rows, but users could edit their own balances directly, and anon held grants
-- it should never have.
--
-- 1. Stop the old defaults for anything created from now on.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, service_role;

-- 2. Remove everything the defaults granted on existing tables…
revoke all on all tables in schema public from anon, authenticated, service_role;

-- 3. …and grant back exactly what each table needs (same as the earlier migrations).
grant select on public.profiles to authenticated;
grant update (display_name, currency, timezone, pond_target_cents, bonus_rule, onboarding_step) on public.profiles to authenticated;
grant select, insert, update, delete on public.accounts to authenticated;
grant select, insert, update, delete on public.pay_schedules to authenticated;
grant select, insert, update, delete on public.paycheck_overrides to authenticated;
grant select, insert, delete on public.bills to authenticated;
grant update (name, amount_cents, frequency, due_day, due_month, anchor_date, category, account_id, source) on public.bills to authenticated;
grant select, insert, update, delete on public.essentials to authenticated;
grant select, insert, delete on public.debts to authenticated;
grant update (name, kind, account_id, original_balance_cents, apr_bps, min_payment_cents, due_day, rank) on public.debts to authenticated;
grant select, insert, delete on public.savings_goals to authenticated;
grant update (name, target_cents, rank, target_date) on public.savings_goals to authenticated;
grant select on public.pond to authenticated;
grant select, insert, update, delete on public.allocation_overrides to authenticated;
grant select, insert, update, delete on public.month_plans to authenticated;
grant select on public.movements to authenticated;
grant select, insert, update, delete on public.imports to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.recurring_merchants to authenticated;
grant select, insert, update, delete on public.category_limits to authenticated;
grant select on public.challenges to authenticated;
grant select, insert, update, delete on public.challenges to service_role;
grant select, insert, update, delete on public.user_challenges to authenticated;
