-- M2: every user gets a profile, a pond row and the default "General savings"
-- goal (no target, ranked last, can't be deleted) when they sign up (docs/06).
-- SECURITY DEFINER because it runs as part of the auth sign-up insert; it lives
-- in the private schema (not exposed to the Data API) and only touches the new
-- user's own rows.

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  insert into public.pond (user_id) values (new.id) on conflict do nothing;
  insert into public.savings_goals (user_id, name, target_cents, rank, is_default)
  values (new.id, 'General savings', null, 1000000, true)
  on conflict do nothing;
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Users who signed up before this migration (M0 testing).
insert into public.profiles (user_id) select id from auth.users on conflict do nothing;
insert into public.pond (user_id) select id from auth.users on conflict do nothing;
insert into public.savings_goals (user_id, name, target_cents, rank, is_default)
  select id, 'General savings', null, 1000000, true from auth.users u
  where not exists (select 1 from public.savings_goals g where g.user_id = u.id and g.is_default);
