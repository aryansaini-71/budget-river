-- M2 part C: what the first month plan starts from (onboarding step 7).
-- plan_start_date: the day the plan starts (sign-up / onboarding finished); its
--   month is the setup month (engine planFromDate).
-- pool_start_cents: "How much is already set aside for upcoming bills?" — the
--   bills pool on plan_start_date. Later months carry the pool from the
--   previous month's saved plan (month_plans).
alter table public.profiles
  add column plan_start_date date,
  add column pool_start_cents bigint check (pool_start_cents >= 0 and pool_start_cents < 100000000);
grant update (plan_start_date, pool_start_cents) on public.profiles to authenticated;
