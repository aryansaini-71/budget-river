-- M2: statement import and "spend less" tables (docs/06; used from M4/M5).
-- imports hold metadata only: never the file or its raw text (CLAUDE.md rule 5).

create table public.imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bank text check (length(bank) <= 60),
  period_start date,
  period_end date,
  tx_count int not null default 0 check (tx_count >= 0),
  balance_check_ok boolean,
  status text not null default 'processing' check (status in ('processing', 'needs_review', 'done', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (id, user_id)
);
create index imports_user_id_idx on public.imports (user_id);
create trigger imports_updated_at before update on public.imports for each row execute function private.set_updated_at();
alter table public.imports enable row level security;
create policy "imports: owner can read" on public.imports for select to authenticated using ((select auth.uid()) = user_id);
create policy "imports: owner can add" on public.imports for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "imports: owner can change" on public.imports for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "imports: owner can delete" on public.imports for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.imports to authenticated;

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid,
  date date not null,
  description text not null check (length(description) <= 200), -- redacted merchant text
  merchant_key text check (length(merchant_key) <= 100),
  amount_cents bigint not null check (amount_cents <> 0 and abs(amount_cents) < 100000000), -- + in / − out
  category text,
  note text check (length(note) <= 200),
  source text not null default 'manual' check (source in ('import', 'manual')),
  import_id uuid,
  dedupe_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (user_id, dedupe_hash),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id),
  foreign key (import_id, user_id) references public.imports (id, user_id) on delete set null (import_id)
);
create index transactions_user_id_date_idx on public.transactions (user_id, date);
create index transactions_account_id_idx on public.transactions (account_id);
create index transactions_import_id_idx on public.transactions (import_id);
create trigger transactions_updated_at before update on public.transactions for each row execute function private.set_updated_at();
alter table public.transactions enable row level security;
create policy "transactions: owner can read" on public.transactions for select to authenticated using ((select auth.uid()) = user_id);
create policy "transactions: owner can add" on public.transactions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "transactions: owner can change" on public.transactions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "transactions: owner can delete" on public.transactions for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.transactions to authenticated;

create table public.recurring_merchants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  merchant_key text not null check (length(merchant_key) <= 100),
  kind text not null check (kind in ('subscription', 'income', 'bill', 'debt_payment')),
  avg_amount_cents bigint not null check (abs(avg_amount_cents) < 100000000),
  interval_days int not null check (interval_days > 0),
  status text not null default 'detected' check (status in ('detected', 'kept', 'cancel_reminder', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (user_id, merchant_key)
);
create trigger recurring_merchants_updated_at before update on public.recurring_merchants for each row execute function private.set_updated_at();
alter table public.recurring_merchants enable row level security;
create policy "recurring_merchants: owner can read" on public.recurring_merchants for select to authenticated using ((select auth.uid()) = user_id);
create policy "recurring_merchants: owner can add" on public.recurring_merchants for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "recurring_merchants: owner can change" on public.recurring_merchants for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "recurring_merchants: owner can delete" on public.recurring_merchants for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.recurring_merchants to authenticated;

create table public.category_limits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null check (length(category) between 1 and 60),
  monthly_cents bigint not null check (monthly_cents > 0 and monthly_cents < 100000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  unique (user_id, category)
);
create trigger category_limits_updated_at before update on public.category_limits for each row execute function private.set_updated_at();
alter table public.category_limits enable row level security;
create policy "category_limits: owner can read" on public.category_limits for select to authenticated using ((select auth.uid()) = user_id);
create policy "category_limits: owner can add" on public.category_limits for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "category_limits: owner can change" on public.category_limits for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "category_limits: owner can delete" on public.category_limits for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.category_limits to authenticated;

-- challenges: global, read-only list (exception to "every table has user_id", CLAUDE.md rule 3).
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null,
  days int not null check (days > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create trigger challenges_updated_at before update on public.challenges for each row execute function private.set_updated_at();
alter table public.challenges enable row level security;
create policy "challenges: signed-in users can read" on public.challenges for select to authenticated using (true);
grant select on public.challenges to authenticated;
-- The list is maintained server-side (secret key only).
grant select, insert, update, delete on public.challenges to service_role;

create table public.user_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  status text not null default 'active' check (status in ('active', 'won', 'lost')),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  check (ends_on >= starts_on)
);
create index user_challenges_user_id_idx on public.user_challenges (user_id);
create index user_challenges_challenge_id_idx on public.user_challenges (challenge_id);
create trigger user_challenges_updated_at before update on public.user_challenges for each row execute function private.set_updated_at();
alter table public.user_challenges enable row level security;
create policy "user_challenges: owner can read" on public.user_challenges for select to authenticated using ((select auth.uid()) = user_id);
create policy "user_challenges: owner can add" on public.user_challenges for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "user_challenges: owner can change" on public.user_challenges for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "user_challenges: owner can delete" on public.user_challenges for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.user_challenges to authenticated;
