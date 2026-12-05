-- Planner update 10: correction rows also record the balance after the change
-- (audit). amount_cents stays the signed difference (new − old): positive =
-- the balance went up, negative = it went down. balance_after_cents is set on
-- balance_correction rows only.

alter table public.movements
  add column balance_after_cents bigint check (balance_after_cents >= 0 and balance_after_cents < 100000000);
alter table public.movements
  add constraint movements_balance_after_only_on_corrections
  check ((kind = 'balance_correction') = (balance_after_cents is not null));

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
  insert into public.movements (user_id, date, kind, amount_cents, balance_after_cents, debt_id, goal_id, bill_id, channel, note)
  values (
    v_uid, p_date, 'balance_correction', p_new_balance_cents - v_old, p_new_balance_cents,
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
