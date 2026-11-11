-- M2.7 Foundation: roles, profiles, staff permissions, settings, audit log, RLS helpers.
-- See docs/ARCHITECTURE.md §2–§3.1. Everything here must also run on self-hosted Supabase (§8).

------------------------------------------------------------------------------
-- 0. Least-privilege defaults
------------------------------------------------------------------------------
-- Supabase grants every new table/function in `public` to anon and authenticated by default.
-- We revoke that: `anon` gets nothing, and `authenticated` only gets what each table grants explicitly.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;

-- Private schema for helper functions. PostgREST does not expose it, so these are not API endpoints.
create schema if not exists app;
revoke all on schema app from public, anon;
grant usage on schema app to authenticated, service_role;
alter default privileges for role postgres in schema app revoke execute on functions from public, anon;

------------------------------------------------------------------------------
-- 1. Types
------------------------------------------------------------------------------
create type public.app_role as enum ('customer', 'driver', 'admin');

-- Staff permission flags for admins (DECISIONS.md D-27).
create type public.staff_permission as enum (
  'review_shipments',
  'manage_jobs',
  'verify_documents',
  'verify_payments',
  'record_payouts',
  'manage_staff',
  'manage_settings'
);

------------------------------------------------------------------------------
-- 2. Tables
------------------------------------------------------------------------------
create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  role               public.app_role not null default 'customer',
  full_name          text check (full_name is null or char_length(full_name) between 1 and 200),
  -- E.164, e.g. +251911234567. Unique because it is a sign-in identifier (D-05). Not SMS-verified (D-05a).
  phone              text unique check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  preferred_language text check (preferred_language is null or preferred_language in ('en', 'om', 'am')),
  business_name      text check (business_name is null or char_length(business_name) <= 200),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- Customers and drivers must have a phone number (D-05). Admins are created by script.
  constraint profiles_phone_required check (role = 'admin' or phone is not null)
);
comment on table public.profiles is 'One row per auth user. Role is never client-writable.';

create table public.staff_permissions (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  permission public.staff_permission not null,
  granted_by uuid references public.profiles (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, permission)
);
comment on table public.staff_permissions is 'Admin permission flags (D-27). Changed only by the staff-admin Edge Function.';

create table public.app_settings (
  key          text primary key check (key ~ '^[a-z0-9_]+(\.[a-z0-9_]+)+$'),
  value        jsonb not null,
  is_public    boolean not null default false,
  decision_ref text,
  description  text not null,
  updated_by   uuid references public.profiles (id),
  updated_at   timestamptz not null default now()
);
comment on table public.app_settings is 'Server-side config for open decisions (docs/DECISIONS.md). Changed only via admin_update_setting().';

create table public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor_id   uuid,
  actor_role public.app_role,
  action     text not null,
  entity     text not null,
  entity_id  text,
  reason     text,
  details    jsonb not null default '{}'::jsonb
);
comment on table public.audit_log is 'Append-only record of who did what, when and why. Written only by security definer functions.';
create index audit_log_entity_idx on public.audit_log (entity, entity_id);
create index audit_log_actor_idx on public.audit_log (actor_id, at desc);

------------------------------------------------------------------------------
-- 3. Generic triggers
------------------------------------------------------------------------------
create function app.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function app.touch_updated_at();
create trigger app_settings_touch before update on public.app_settings
  for each row execute function app.touch_updated_at();

-- The audit log can never be changed or deleted, by anyone (including admins and the service role).
create function app.forbid_change() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = 'insufficient_privilege';
end;
$$;

create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function app.forbid_change();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function app.forbid_change();

------------------------------------------------------------------------------
-- 4. Helper functions (role checks read profiles live, never JWT claims)
------------------------------------------------------------------------------
create function app.uid() returns uuid
language sql stable
set search_path = ''
as $$ select auth.uid() $$;

create function app.role() returns public.app_role
language sql stable security definer
set search_path = ''
as $$ select p.role from public.profiles p where p.id = auth.uid() $$;

create function app.setting(setting_key text) returns jsonb
language sql stable security definer
set search_path = ''
as $$ select s.value from public.app_settings s where s.key = setting_key $$;

-- Admin = admin role AND, when admin.require_mfa is on, an MFA-verified session (aal2). D-49.
create function app.is_admin() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role = 'admin' from public.profiles p where p.id = auth.uid())
    and (
      coalesce((select s.value = 'true'::jsonb from public.app_settings s where s.key = 'admin.require_mfa'), true) = false
      or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    ),
    false
  )
$$;

create function app.has_perm(perm public.staff_permission) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select app.is_admin() and exists (
    select 1 from public.staff_permissions sp where sp.user_id = auth.uid() and sp.permission = perm
  )
$$;

-- Writes one audit row as the current user. Called from other security definer functions only.
create function app.audit(
  p_action text, p_entity text, p_entity_id text, p_reason text default null, p_details jsonb default '{}'::jsonb
) returns void
language sql security definer
set search_path = ''
as $$
  insert into public.audit_log (actor_id, actor_role, action, entity, entity_id, reason, details)
  values (auth.uid(), app.role(), p_action, p_entity, p_entity_id, p_reason, coalesce(p_details, '{}'::jsonb))
$$;

revoke execute on all functions in schema app from public, anon;
grant execute on function app.uid(), app.role(), app.setting(text), app.is_admin(), app.has_perm(public.staff_permission)
  to authenticated, service_role;
-- app.audit is not granted to authenticated: only security definer functions (owned by postgres) call it.
grant execute on function app.audit(text, text, text, text, jsonb) to service_role;

------------------------------------------------------------------------------
-- 5. New user -> profile (sign-up can only create customers or drivers)
------------------------------------------------------------------------------
create function app.handle_new_user() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  requested text := meta ->> 'role';
  lang text := meta ->> 'preferred_language';
begin
  insert into public.profiles (id, role, full_name, phone, preferred_language, business_name)
  values (
    new.id,
    -- Never trust a client-requested 'admin'. Admins are promoted by scripts/create-admin.ts.
    case when requested in ('customer', 'driver') then requested::public.app_role else 'customer' end,
    nullif(trim(meta ->> 'full_name'), ''),
    nullif(trim(coalesce(meta ->> 'phone', new.phone)), ''),
    case when lang in ('en', 'om', 'am') then lang else null end,
    nullif(trim(meta ->> 'business_name'), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_user();

------------------------------------------------------------------------------
-- 6. Privileges and Row Level Security
------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.staff_permissions enable row level security;
alter table public.app_settings enable row level security;
alter table public.audit_log enable row level security;

revoke all on public.profiles, public.staff_permissions, public.app_settings, public.audit_log from anon, authenticated;

-- profiles: read own (admins read all); update own contact fields only. Role is not updatable by clients.
grant select on public.profiles to authenticated;
grant update (full_name, phone, preferred_language, business_name) on public.profiles to authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select app.is_admin()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- staff_permissions: read own; staff managers read all. Writes only via staff-admin Edge Function.
grant select on public.staff_permissions to authenticated;
create policy staff_permissions_select on public.staff_permissions for select to authenticated
  using (user_id = (select auth.uid()) or (select app.has_perm('manage_staff')));

-- app_settings: public keys readable by any signed-in user; admins read all. Writes only via RPC below.
grant select on public.app_settings to authenticated;
create policy app_settings_select on public.app_settings for select to authenticated
  using (is_public or (select app.is_admin()));

-- audit_log: admins only. No client insert/update/delete privilege at all.
grant select on public.audit_log to authenticated;
create policy audit_log_select on public.audit_log for select to authenticated
  using ((select app.is_admin()));

------------------------------------------------------------------------------
-- 7. RPC: change a setting (manage_settings permission, audited)
------------------------------------------------------------------------------
create function public.admin_update_setting(p_key text, p_value jsonb, p_reason text)
returns public.app_settings
language plpgsql security definer
set search_path = ''
as $$
declare
  old_value jsonb;
  result public.app_settings;
begin
  if not app.has_perm('manage_settings') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'a reason is required' using errcode = 'check_violation';
  end if;

  select value into old_value from public.app_settings where key = p_key for update;
  if not found then
    raise exception 'unknown setting %', p_key using errcode = 'no_data_found';
  end if;

  update public.app_settings
     set value = p_value, updated_by = auth.uid()
   where key = p_key
  returning * into result;

  perform app.audit('setting.update', 'app_settings', p_key, p_reason,
                    jsonb_build_object('old', old_value, 'new', p_value));
  return result;
end;
$$;

revoke execute on function public.admin_update_setting(text, jsonb, text) from public, anon;
grant execute on function public.admin_update_setting(text, jsonb, text) to authenticated;

------------------------------------------------------------------------------
-- 8. Settings for open decisions (defaults = "Suggested default" in DECISIONS.md)
------------------------------------------------------------------------------
insert into public.app_settings (key, value, is_public, decision_ref, description) values
  ('admin.native_enabled',                 'false', true,  'D-04', 'Admin area available in the mobile app'),
  ('admin.require_mfa',                    'true',  false, 'D-49', 'Admin actions require an MFA-verified (aal2) session'),
  ('auth.methods',                         '["email_password","phone_password"]', true, 'D-05', 'Enabled sign-in methods'),
  ('driver_docs.health_certificate_required', 'true', true, 'D-10', 'Drivers must upload a health certificate'),
  ('driver_docs.expiry_warning_days',      '30',    true,  'D-13', 'Warn drivers this many days before a document expires'),
  ('driver_docs.block_bidding_on_expiry',  'true',  true,  'D-13', 'Expired required documents block bidding'),
  ('uploads.max_bytes',                    '10485760', true, 'D-12', 'Maximum upload size in bytes (10 MB)'),
  ('uploads.allowed_mime',                 '["image/jpeg","image/png","image/webp","application/pdf"]', true, 'D-12', 'Accepted upload types'),
  ('uploads.scan_required',                'false', false, 'D-12', 'Uploads must pass malware scanning before use (true in production)'),
  ('storage.signed_url_ttl_s',             '120',   false, null,   'Lifetime of signed file URLs in seconds'),
  ('vehicles.max_per_driver',              '1',     true,  'D-14', 'Maximum vehicles per driver account'),
  ('driver_approval.checklist',            '["licence_valid","licence_matches_name","vehicle_details_plausible","phone_verified_by_call"]', false, 'D-15', 'Checks staff tick before approving a driver'),
  ('shipments.min_lead_hours',             '24',    true,  'D-18', 'Earliest preferred collection time, hours from now'),
  ('matching.mode',                        '"category_and_capacity"', false, 'D-22', 'How drivers are matched to jobs'),
  ('bids.default_deadline_hours',          '24',    false, 'D-24', 'Default bid deadline offered when publishing a job'),
  ('bids.allow_withdraw',                  'false', true,  'D-25', 'Drivers may withdraw a bid before the deadline'),
  ('bids.allow_revise',                    'false', true,  'D-25', 'Drivers may revise a bid before the deadline'),
  ('jobs.allow_photos',                    'false', false, 'D-26', 'Admins may attach sanitised goods photos to job posts'),
  ('reference.prefix',                     '"FE"',  false, 'D-28', 'Prefix of booking/payment references'),
  ('finance.show_fee_breakdown',           'false', false, 'D-31', 'Customers see driver price and fee separately'),
  ('finance.whole_birr_only',              'false', true,  'D-32', 'Amounts must be whole birr (no santim)'),
  ('quotes.expiry_hours',                  'null',  false, 'D-34', 'Quote validity in hours (null = no expiry)'),
  ('release.driver_details_after',         '"paid"', false, 'D-39', 'Status after which the assigned driver gets exact details (approved)'),
  ('delivery.confirmed_by',                '"operator"', false, 'D-40', 'Who confirms delivery'),
  ('delivery.require_code',                'false', false, 'D-40', 'Recipient must give a delivery code'),
  ('tracking.interval_s',                  '60',    true,  'D-44', 'Seconds between location updates while moving'),
  ('tracking.stale_after_s',               '600',   true,  'D-44', 'A position older than this is shown as stale'),
  ('tracking.retention_days',              'null',  false, 'D-44', 'Days to keep positions after settlement (null = not decided, keep)'),
  ('i18n.fallback_language',               '"en"',  true,  'D-47', 'Language used when no supported language is detected'),
  ('support.contact',                      '{"phone":null,"hours":null,"placeholder":true}', true, 'D-46', 'Business support contact shown to users (PLACEHOLDER(D-46))');
