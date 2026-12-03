-- M2: movements (docs/06) — what actually happened. Every balance change goes
-- through public.apply_movement or public.correct_balance, which insert the
-- movement and update the balance in one transaction.
--
-- Both functions are SECURITY DEFINER because signed-in users have no UPDATE
-- grant on balance columns (see core_tables). They check the caller
-- (auth.uid()) and that every referenced row is the caller's own.

create table public.movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  kind text not null check (kind in (
    'paycheck_received', 'bill_paid', 'debt_payment', 'to_bill_set_aside',
    'to_savings', 'to_pond', 'from_pond', 'from_savings', 'balance_correction'
  )),
  -- Always positive; kind gives the direction. Exception: balance_correction
  -- stores the signed difference (new − old), never 0.
  amount_cents bigint not null check (
    abs(amount_cents) < 100000000
    and (amount_cents > 0 or (kind = 'balance_correction' and amount_cents <> 0))
  ),
  schedule_id uuid,
  pay_date date,
  bill_id uuid,
  debt_id uuid,
  goal_id uuid,
  channel text check (channel in ('reserve', 'pond', 'extraDebt', 'savings', 'fun')),
  note text check (length(note) <= 200),
  source text not null default 'manual' check (source in ('manual', 'import', 'sync')),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  foreign key (schedule_id, user_id) references public.pay_schedules (id, user_id) on delete set null (schedule_id),
  foreign key (bill_id, user_id) references public.bills (id, user_id) on delete set null (bill_id),
  foreign key (debt_id, user_id) references public.debts (id, user_id) on delete set null (debt_id),
  foreign key (goal_id, user_id) references public.savings_goals (id, user_id) on delete set null (goal_id)
);
create index movements_user_id_date_idx on public.movements (user_id, date);
create index movements_schedule_id_idx on public.movements (schedule_id);
create index movements_bill_id_idx on public.movements (bill_id);
create index movements_debt_id_idx on public.movements (debt_id);
create index movements_goal_id_idx on public.movements (goal_id);
create trigger movements_updated_at before update on public.movements
  for each row execute function private.set_updated_at();
alter table public.movements enable row level security;
create policy "movements: owner can read" on public.movements
  for select to authenticated using ((select auth.uid()) = user_id);
-- Read only for users: movements are written by the functions below.
grant select on public.movements to authenticated;

create or replace function public.apply_movement(
  p_kind text,
  p_amount_cents bigint,
  p_date date,
  p_debt_id uuid default null,
  p_goal_id uuid default null,
  p_bill_id uuid default null,
  p_channel text default null,
  p_schedule_id uuid default null,
  p_pay_date date default null,
  p_note text default null,
  p_source text default 'manual'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_balance bigint;
  v_frequency text;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_kind = 'balance_correction' then
    raise exception 'use correct_balance for balance corrections' using errcode = '22023';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'amount must be positive' using errcode = '22023';
  end if;

  -- Every referenced row must be the caller's own.
  if p_debt_id is not null and not exists (select 1 from public.debts where id = p_debt_id and user_id = v_uid) then
    raise exception 'debt not found' using errcode = '42501';
  end if;
  if p_goal_id is not null and not exists (select 1 from public.savings_goals where id = p_goal_id and user_id = v_uid) then
    raise exception 'goal not found' using errcode = '42501';
  end if;
  if p_bill_id is not null and not exists (select 1 from public.bills where id = p_bill_id and user_id = v_uid) then
    raise exception 'bill not found' using errcode = '42501';
  end if;
  if p_schedule_id is not null and not exists (select 1 from public.pay_schedules where id = p_schedule_id and user_id = v_uid) then
    raise exception 'pay schedule not found' using errcode = '42501';
  end if;

  case p_kind
    when 'paycheck_received' then
      if p_schedule_id is null or p_pay_date is null then
        raise exception 'paycheck_received needs schedule and pay date' using errcode = '22023';
      end if;
    when 'bill_paid' then
      if p_bill_id is null then raise exception 'bill_paid needs a bill' using errcode = '22023'; end if;
      select frequency into v_frequency from public.bills where id = p_bill_id;
      if v_frequency = 'yearly' then
        -- A yearly bill is paid from its set-aside.
        update public.bills set set_aside_cents = greatest(0, set_aside_cents - p_amount_cents) where id = p_bill_id;
      end if;
    when 'to_bill_set_aside' then
      if p_bill_id is null then raise exception 'to_bill_set_aside needs a bill' using errcode = '22023'; end if;
      update public.bills set set_aside_cents = set_aside_cents + p_amount_cents where id = p_bill_id;
    when 'debt_payment' then
      if p_debt_id is null then raise exception 'debt_payment needs a debt' using errcode = '22023'; end if;
      update public.debts
        set balance_cents = greatest(0, balance_cents - p_amount_cents),
            paid_off_at = case when balance_cents - p_amount_cents <= 0 then coalesce(paid_off_at, p_date) else paid_off_at end
        where id = p_debt_id;
    when 'to_savings' then
      if p_goal_id is null then raise exception 'to_savings needs a goal' using errcode = '22023'; end if;
      update public.savings_goals set saved_cents = saved_cents + p_amount_cents where id = p_goal_id;
    when 'from_savings' then
      if p_goal_id is null then raise exception 'from_savings needs a goal' using errcode = '22023'; end if;
      select saved_cents into v_balance from public.savings_goals where id = p_goal_id for update;
      if v_balance < p_amount_cents then raise exception 'not enough saved' using errcode = '22023'; end if;
      update public.savings_goals set saved_cents = saved_cents - p_amount_cents where id = p_goal_id;
    when 'to_pond' then
      update public.pond set balance_cents = balance_cents + p_amount_cents where user_id = v_uid;
    when 'from_pond' then
      select balance_cents into v_balance from public.pond where user_id = v_uid for update;
      if v_balance < p_amount_cents then raise exception 'not enough in the pond' using errcode = '22023'; end if;
      update public.pond set balance_cents = balance_cents - p_amount_cents where user_id = v_uid;
    else
      raise exception 'unknown movement kind %', p_kind using errcode = '22023';
  end case;

  insert into public.movements (user_id, date, kind, amount_cents, schedule_id, pay_date, bill_id, debt_id, goal_id, channel, note, source)
  values (v_uid, p_date, p_kind, p_amount_cents, p_schedule_id, p_pay_date, p_bill_id, p_debt_id, p_goal_id, p_channel, p_note, p_source)
  returning id into v_id;
  return v_id;
end;
$$;

-- "Update balance": the user enters what their statement says; the signed
-- difference is stored as a balance_correction. Returns null if nothing changed.
-- p_target: 'debt' | 'goal' | 'bill_set_aside' | 'pond' (p_id unused for 'pond').
create or replace function public.correct_balance(
  p_target text,
  p_id uuid,
  p_new_balance_cents bigint,
  p_date date,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_old bigint;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_new_balance_cents is null or p_new_balance_cents < 0 then
    raise exception 'balance must be 0 or more' using errcode = '22023';
  end if;

  case p_target
    when 'debt' then
      select balance_cents into v_old from public.debts where id = p_id and user_id = v_uid for update;
      if not found then raise exception 'debt not found' using errcode = '42501'; end if;
      update public.debts
        set balance_cents = p_new_balance_cents,
            paid_off_at = case when p_new_balance_cents = 0 then coalesce(paid_off_at, p_date) else null end
        where id = p_id;
    when 'goal' then
      select saved_cents into v_old from public.savings_goals where id = p_id and user_id = v_uid for update;
      if not found then raise exception 'goal not found' using errcode = '42501'; end if;
      update public.savings_goals set saved_cents = p_new_balance_cents where id = p_id;
    when 'bill_set_aside' then
      select set_aside_cents into v_old from public.bills where id = p_id and user_id = v_uid for update;
      if not found then raise exception 'bill not found' using errcode = '42501'; end if;
      update public.bills set set_aside_cents = p_new_balance_cents where id = p_id;
    when 'pond' then
      select balance_cents into v_old from public.pond where user_id = v_uid for update;
      if not found then raise exception 'pond not found' using errcode = '42501'; end if;
      update public.pond set balance_cents = p_new_balance_cents where user_id = v_uid;
    else
      raise exception 'unknown target %', p_target using errcode = '22023';
  end case;

  if p_new_balance_cents = v_old then
    return null;
  end if;
  insert into public.movements (user_id, date, kind, amount_cents, debt_id, goal_id, bill_id, channel, note)
  values (
    v_uid, p_date, 'balance_correction', p_new_balance_cents - v_old,
    case when p_target = 'debt' then p_id end,
    case when p_target = 'goal' then p_id end,
    case when p_target = 'bill_set_aside' then p_id end,
    case when p_target = 'pond' then 'pond' end,
    p_note
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- New functions are executable by PUBLIC by default: signed-in users only.
revoke execute on function public.apply_movement(text, bigint, date, uuid, uuid, uuid, text, uuid, date, text, text) from public, anon;
grant execute on function public.apply_movement(text, bigint, date, uuid, uuid, uuid, text, uuid, date, text, text) to authenticated;
revoke execute on function public.correct_balance(text, uuid, bigint, date, text) from public, anon;
grant execute on function public.correct_balance(text, uuid, bigint, date, text) to authenticated;
