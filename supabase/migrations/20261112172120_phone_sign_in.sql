-- M3.1a Phone + password sign-in (DECISIONS D-05).
-- The `phone-sign-in` Edge Function (service role) turns a phone number into the account's email
-- here, then signs in with the password through Supabase Auth. Nothing in this file is callable
-- by app users: the email behind a phone number must never leak.

create table public.phone_sign_in_attempts (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  phone      text not null,
  ip         text,
  succeeded  boolean not null
);
comment on table public.phone_sign_in_attempts is
  'Phone sign-in attempts, for rate limiting and security review. Written only by the phone-sign-in Edge Function.';
create index phone_sign_in_attempts_phone_idx on public.phone_sign_in_attempts (phone, at desc);
create index phone_sign_in_attempts_ip_idx on public.phone_sign_in_attempts (ip, at desc);

alter table public.phone_sign_in_attempts enable row level security;
revoke all on public.phone_sign_in_attempts from anon, authenticated;
grant select on public.phone_sign_in_attempts to authenticated;
create policy phone_sign_in_attempts_select on public.phone_sign_in_attempts for select to authenticated
  using ((select app.is_admin()));

-- Limits (config, so they can be tuned without a release).
insert into public.app_settings (key, value, is_public, decision_ref, description) values
  ('auth.phone_sign_in_max_failures_per_phone', '5',  false, 'D-05', 'Failed phone sign-ins allowed per phone number per window'),
  ('auth.phone_sign_in_max_failures_per_ip',    '20', false, 'D-05', 'Failed phone sign-ins allowed per network address per window'),
  ('auth.phone_sign_in_window_minutes',         '15', false, 'D-05', 'Length of the phone sign-in rate-limit window');

/**
 * Returns the email of the account with this phone number, or null when there is none.
 * Raises 'rate_limited' (errcode P0001, hint 'rate_limited') when too many recent attempts failed
 * for this phone or this address. Service role only.
 */
create function public.phone_sign_in_lookup(p_phone text, p_ip text)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  window_start timestamptz := now() - make_interval(mins => coalesce((app.setting('auth.phone_sign_in_window_minutes'))::int, 15));
  phone_failures int;
  ip_failures int;
  result text;
begin
  select count(*) into phone_failures from public.phone_sign_in_attempts
   where phone = p_phone and not succeeded and at > window_start;
  select count(*) into ip_failures from public.phone_sign_in_attempts
   where p_ip is not null and ip = p_ip and not succeeded and at > window_start;

  if phone_failures >= coalesce((app.setting('auth.phone_sign_in_max_failures_per_phone'))::int, 5)
     or ip_failures >= coalesce((app.setting('auth.phone_sign_in_max_failures_per_ip'))::int, 20) then
    raise exception 'too many failed attempts' using hint = 'rate_limited';
  end if;

  select u.email into result
    from public.profiles p
    join auth.users u on u.id = p.id
   where p.phone = p_phone
     and p.role in ('customer', 'driver') -- admins sign in on the website, with MFA (D-04, D-49)
     and u.deleted_at is null;
  return result;
end;
$$;

create function public.phone_sign_in_record(p_phone text, p_ip text, p_succeeded boolean)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.phone_sign_in_attempts (phone, ip, succeeded) values (p_phone, p_ip, p_succeeded);
$$;

revoke execute on function public.phone_sign_in_lookup(text, text) from public, anon, authenticated;
revoke execute on function public.phone_sign_in_record(text, text, boolean) from public, anon, authenticated;
grant execute on function public.phone_sign_in_lookup(text, text) to service_role;
grant execute on function public.phone_sign_in_record(text, text, boolean) to service_role;
