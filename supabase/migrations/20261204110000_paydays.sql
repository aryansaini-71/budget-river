-- Planner update 10: semi-monthly pattern and "Paid on a different day?".

-- Semi-monthly schedules say which two days: the 1st & 15th or the 15th & last day.
alter table public.pay_schedules
  add column semimonthly_pattern text check (semimonthly_pattern in ('1_15', '15_last'));
update public.pay_schedules set semimonthly_pattern = '1_15' where frequency = 'semimonthly';
alter table public.pay_schedules
  add constraint pay_schedules_semimonthly_pattern_required
  check ((frequency = 'semimonthly') = (semimonthly_pattern is not null));

-- A paycheck override is matched by the normal payday (pay_date) and can change
-- the amount, the day the money arrives (new_date), or both.
alter table public.paycheck_overrides alter column amount_cents drop not null;
alter table public.paycheck_overrides
  add column new_date date,
  add constraint paycheck_overrides_changes_something check (amount_cents is not null or new_date is not null),
  add constraint paycheck_overrides_new_date_near check (new_date is null or abs(new_date - pay_date) <= 31);
comment on column public.paycheck_overrides.pay_date is 'the normal payday (scheduled day, before any weekend move)';
