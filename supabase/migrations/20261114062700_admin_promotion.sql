-- M3.2 Admin accounts, part 2.
-- Supabase Auth's admin "create user" inserts the account first and writes app_metadata straight
-- afterwards in the same transaction, so the insert trigger cannot see `freight_role` yet.
-- 1. When app_metadata.freight_role becomes 'admin', promote the profile (and drop any phone).
-- 2. "Customers and drivers must have a phone" is checked at the end of the transaction
--    instead of per statement, so the insert-then-promote sequence is valid. The rule is unchanged.

------------------------------------------------------------------------------
-- 1. Promotion from server-only app_metadata
------------------------------------------------------------------------------
create function app.handle_user_app_metadata() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'freight_role', '') = 'admin'
     and coalesce(old.raw_app_meta_data ->> 'freight_role', '') <> 'admin' then
    update public.profiles set role = 'admin', phone = null where id = new.id;
  end if;
  return new;
end;
$$;

-- app_metadata can only be written with the service role (never by app users).
create trigger on_auth_user_app_metadata after update of raw_app_meta_data on auth.users
  for each row execute function app.handle_user_app_metadata();

------------------------------------------------------------------------------
-- 2. Phone rule, checked at commit
------------------------------------------------------------------------------
alter table public.profiles drop constraint profiles_phone_required;

create function app.check_profile_phone() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  current public.profiles;
begin
  -- Re-read the row: by commit time it may have changed since this trigger was queued.
  select * into current from public.profiles where id = new.id;
  if found and current.role <> 'admin' and current.phone is null then
    raise exception 'customers and drivers must have a phone number'
      using errcode = 'check_violation', constraint = 'profiles_phone_required';
  end if;
  return null;
end;
$$;

create constraint trigger profiles_phone_required
  after insert or update of role, phone on public.profiles
  deferrable initially deferred
  for each row execute function app.check_profile_phone();

revoke execute on function app.handle_user_app_metadata(), app.check_profile_phone() from public, anon, authenticated;
