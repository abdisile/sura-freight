-- M3.2 Admin accounts, part 3.
-- Supabase Auth writes app_metadata in a separate step after creating the user, so the sign-up
-- trigger cannot rely on it. Instead scripts/create-admin.mjs (service role) first records the
-- email here; when that account is created within 15 minutes, the trigger makes it an admin and
-- removes the entry. Only the service role can write this table, so app users cannot use it.

create table public.pending_admins (
  email      text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
comment on table public.pending_admins is
  'Emails about to become admin accounts (scripts/create-admin.mjs). Entries expire after 15 minutes.';

alter table public.pending_admins enable row level security;
revoke all on public.pending_admins from anon, authenticated;
grant select on public.pending_admins to authenticated;
create policy pending_admins_select on public.pending_admins for select to authenticated
  using ((select app.has_perm('manage_staff')));

create or replace function app.handle_new_user() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  requested text := meta ->> 'role';
  lang text := meta ->> 'preferred_language';
  is_admin boolean;
begin
  delete from public.pending_admins
   where email = lower(new.email) and created_at > now() - interval '15 minutes';
  is_admin := found or coalesce(new.raw_app_meta_data ->> 'freight_role', '') = 'admin';

  insert into public.profiles (id, role, full_name, phone, preferred_language, business_name)
  values (
    new.id,
    case
      when is_admin then 'admin'::public.app_role
      -- Never trust a client-requested 'admin' (user_metadata is client-controlled).
      when requested in ('customer', 'driver') then requested::public.app_role
      else 'customer'
    end,
    nullif(trim(meta ->> 'full_name'), ''),
    -- Admins sign in on the website by email with MFA; no phone sign-in for admins (D-04, D-05).
    case when is_admin then null else nullif(trim(coalesce(meta ->> 'phone', new.phone)), '') end,
    case when lang in ('en', 'om', 'am') then lang else null end,
    nullif(trim(meta ->> 'business_name'), '')
  );
  return new;
end;
$$;
