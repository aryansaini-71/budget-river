-- M2: core setup tables (docs/06). Money in bigint cents, rates in basis points.
-- Every table: user_id + RLS (owner only), explicit grants (new tables are not
-- exposed to the Data API automatically), an index on user_id and on every FK.
-- Balance columns (debts.balance_cents, savings_goals.saved_cents,
-- bills.set_aside_cents, pond.balance_cents) can be set on insert but only
-- changed later through public.apply_movement (next migration): the
-- authenticated role gets column-level UPDATE grants that leave them out.

create schema if not exists private;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- profiles: user_id is the primary key (exception to the id rule, CLAUDE.md rule 3).
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  currency text not null default 'CAD' check (currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'America/Edmonton',
  pond_target_cents bigint not null default 100000 check (pond_target_cents >= 0),
  bonus_rule text not null default 'debt' check (bonus_rule in ('debt', 'savings', 'normal')),
  onboarding_step int not null default 0 check (onboarding_step >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create trigger profiles_updated_at before update on public.profiles for each row execute function private.set_updated_at();
alter table public.profiles enable row level security;
create policy "profiles: owner can read" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "profiles: owner can change" on public.profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select on public.profiles to authenticated;
grant update (display_name, currency, timezone, pond_target_cents, bonus_rule, onboarding_step) on public.profiles to authenticated;

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nickname text not null check (length(nickname) between 1 and 60),
  bank text check (length(bank) <= 60),
  type text not null check (type in ('chequing', 'savings', 'credit_card', 'line_of_credit', 'cash')),
  -- Never a full account or card number (CLAUDE.md rule 4): last 4 digits only.
  last4 char(4) check (last4 ~ '^[0-9]{4}$'),
  credit_limit_cents bigint check (credit_limit_cents >= 0),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (id, user_id)
);
create index accounts_user_id_idx on public.accounts (user_id);
create trigger accounts_updated_at before update on public.accounts for each row execute function private.set_updated_at();
alter table public.accounts enable row level security;
create policy "accounts: owner can read" on public.accounts for select to authenticated using ((select auth.uid()) = user_id);
create policy "accounts: owner can add" on public.accounts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "accounts: owner can change" on public.accounts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "accounts: owner can delete" on public.accounts for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.accounts to authenticated;

create table public.pay_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents < 100000000),
  frequency text not null check (frequency in ('weekly', 'biweekly', 'semimonthly', 'monthly')),
  anchor_date date not null,
  account_id uuid,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (id, user_id),
  -- Composite FK: the account must belong to the same user.
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id)
);
create index pay_schedules_user_id_idx on public.pay_schedules (user_id);
create index pay_schedules_account_id_idx on public.pay_schedules (account_id);
create trigger pay_schedules_updated_at before update on public.pay_schedules for each row execute function private.set_updated_at();
alter table public.pay_schedules enable row level security;
create policy "pay_schedules: owner can read" on public.pay_schedules for select to authenticated using ((select auth.uid()) = user_id);
create policy "pay_schedules: owner can add" on public.pay_schedules for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "pay_schedules: owner can change" on public.pay_schedules for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "pay_schedules: owner can delete" on public.pay_schedules for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.pay_schedules to authenticated;

create table public.paycheck_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  schedule_id uuid not null,
  pay_date date not null,
  amount_cents bigint not null check (amount_cents >= 0 and amount_cents < 100000000),
  received boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (schedule_id, pay_date),
  foreign key (schedule_id, user_id) references public.pay_schedules (id, user_id) on delete cascade
);
create index paycheck_overrides_user_id_idx on public.paycheck_overrides (user_id);
create trigger paycheck_overrides_updated_at before update on public.paycheck_overrides for each row execute function private.set_updated_at();
alter table public.paycheck_overrides enable row level security;
create policy "paycheck_overrides: owner can read" on public.paycheck_overrides for select to authenticated using ((select auth.uid()) = user_id);
create policy "paycheck_overrides: owner can add" on public.paycheck_overrides for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "paycheck_overrides: owner can change" on public.paycheck_overrides for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "paycheck_overrides: owner can delete" on public.paycheck_overrides for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.paycheck_overrides to authenticated;

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents < 100000000),
  frequency text not null check (frequency in ('monthly', 'weekly', 'biweekly', 'yearly')),
  due_day smallint check (due_day between 1 and 31),
  due_month smallint check (due_month between 1 and 12),
  anchor_date date,
  set_aside_cents bigint not null default 0 check (set_aside_cents >= 0),
  category text,
  account_id uuid,
  source text not null default 'manual' check (source in ('manual', 'statement')),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id),
  check (frequency not in ('weekly', 'biweekly') or anchor_date is not null),
  check (frequency not in ('monthly', 'yearly') or due_day is not null),
  check (frequency <> 'yearly' or due_month is not null)
);
create index bills_user_id_idx on public.bills (user_id);
create index bills_account_id_idx on public.bills (account_id);
create trigger bills_updated_at before update on public.bills for each row execute function private.set_updated_at();
alter table public.bills enable row level security;
create policy "bills: owner can read" on public.bills for select to authenticated using ((select auth.uid()) = user_id);
create policy "bills: owner can add" on public.bills for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "bills: owner can change" on public.bills for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "bills: owner can delete" on public.bills for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, delete on public.bills to authenticated;
grant update (name, amount_cents, frequency, due_day, due_month, anchor_date, category, account_id, source) on public.bills to authenticated;

create table public.essentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  monthly_cents bigint not null check (monthly_cents > 0 and monthly_cents < 100000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index essentials_user_id_idx on public.essentials (user_id);
create trigger essentials_updated_at before update on public.essentials for each row execute function private.set_updated_at();
alter table public.essentials enable row level security;
create policy "essentials: owner can read" on public.essentials for select to authenticated using ((select auth.uid()) = user_id);
create policy "essentials: owner can add" on public.essentials for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "essentials: owner can change" on public.essentials for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "essentials: owner can delete" on public.essentials for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.essentials to authenticated;

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  kind text not null check (kind in ('credit_card', 'car_loan', 'student_loan', 'personal_loan', 'line_of_credit', 'other')),
  account_id uuid,
  original_balance_cents bigint not null check (original_balance_cents >= 0 and original_balance_cents < 100000000),
  balance_cents bigint not null check (balance_cents >= 0 and balance_cents < 100000000),
  apr_bps int not null check (apr_bps between 0 and 6000),
  min_payment_cents bigint not null check (min_payment_cents >= 0 and min_payment_cents < 100000000),
  due_day smallint not null check (due_day between 1 and 31),
  rank int not null,
  paid_off_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (id, user_id),
  -- Payoff order, unique per user; deferrable so a reorder can swap ranks in one statement.
  constraint debts_user_rank_key unique (user_id, rank) deferrable initially deferred,
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id)
);
create index debts_account_id_idx on public.debts (account_id);
create trigger debts_updated_at before update on public.debts for each row execute function private.set_updated_at();
alter table public.debts enable row level security;
create policy "debts: owner can read" on public.debts for select to authenticated using ((select auth.uid()) = user_id);
create policy "debts: owner can add" on public.debts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "debts: owner can change" on public.debts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "debts: owner can delete" on public.debts for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, delete on public.debts to authenticated;
grant update (name, kind, account_id, original_balance_cents, apr_bps, min_payment_cents, due_day, rank) on public.debts to authenticated;

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  target_cents bigint check (target_cents > 0 and target_cents < 100000000),
  saved_cents bigint not null default 0 check (saved_cents >= 0),
  rank int not null default 1,
  target_date date,
  -- The auto-created "General savings" goal: no target, one per user, can't be deleted.
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (id, user_id),
  check (not is_default or target_cents is null)
);
create index savings_goals_user_id_idx on public.savings_goals (user_id);
create unique index savings_goals_one_default_idx on public.savings_goals (user_id) where is_default;
create trigger savings_goals_updated_at before update on public.savings_goals for each row execute function private.set_updated_at();
alter table public.savings_goals enable row level security;
create policy "savings_goals: owner can read" on public.savings_goals for select to authenticated using ((select auth.uid()) = user_id);
create policy "savings_goals: owner can add" on public.savings_goals for insert to authenticated with check ((select auth.uid()) = user_id and not is_default);
create policy "savings_goals: owner can change" on public.savings_goals for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "savings_goals: owner can delete" on public.savings_goals for delete to authenticated using ((select auth.uid()) = user_id and not is_default);
grant select, insert, delete on public.savings_goals to authenticated;
grant update (name, target_cents, rank, target_date) on public.savings_goals to authenticated;

-- pond: one row per user (created on sign-up); balance changes only through movements.
create table public.pond (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  balance_cents bigint not null default 0 check (balance_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create trigger pond_updated_at before update on public.pond for each row execute function private.set_updated_at();
alter table public.pond enable row level security;
create policy "pond: owner can read" on public.pond for select to authenticated using ((select auth.uid()) = user_id);
grant select on public.pond to authenticated;

create table public.allocation_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pay_date date not null,
  schedule_id uuid not null,
  channel text not null check (channel in ('reserve', 'pond', 'extraDebt', 'savings', 'fun')),
  amount_cents bigint not null check (amount_cents >= 0 and amount_cents < 100000000),
  absorb_from text not null default 'fun' check (absorb_from in ('fun', 'savings', 'extraDebt', 'pond')),
  note text check (length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  foreign key (schedule_id, user_id) references public.pay_schedules (id, user_id) on delete cascade
);
create index allocation_overrides_user_id_idx on public.allocation_overrides (user_id);
create index allocation_overrides_schedule_id_idx on public.allocation_overrides (schedule_id);
create trigger allocation_overrides_updated_at before update on public.allocation_overrides for each row execute function private.set_updated_at();
alter table public.allocation_overrides enable row level security;
create policy "allocation_overrides: owner can read" on public.allocation_overrides for select to authenticated using ((select auth.uid()) = user_id);
create policy "allocation_overrides: owner can add" on public.allocation_overrides for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "allocation_overrides: owner can change" on public.allocation_overrides for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "allocation_overrides: owner can delete" on public.allocation_overrides for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.allocation_overrides to authenticated;

-- month_plans: snapshot of the engine's input and output for a month.
create table public.month_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  year smallint not null check (year between 2000 and 2200),
  month smallint not null check (month between 1 and 12),
  engine_version text not null,
  input_json jsonb not null,
  output_json jsonb not null,
  status text not null default 'active' check (status in ('active', 'complete')),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (user_id, year, month)
);
create trigger month_plans_updated_at before update on public.month_plans for each row execute function private.set_updated_at();
alter table public.month_plans enable row level security;
create policy "month_plans: owner can read" on public.month_plans for select to authenticated using ((select auth.uid()) = user_id);
create policy "month_plans: owner can add" on public.month_plans for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "month_plans: owner can change" on public.month_plans for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "month_plans: owner can delete" on public.month_plans for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.month_plans to authenticated;

-- Reorder debts in one statement (the unique rank constraint is checked at commit).
create or replace function public.reorder_debts(p_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.debts
  set rank = array_position(p_ids, id)
  where user_id = (select auth.uid()) and id = any (p_ids);
$$;
revoke execute on function public.reorder_debts(uuid[]) from public, anon;
grant execute on function public.reorder_debts(uuid[]) to authenticated;
