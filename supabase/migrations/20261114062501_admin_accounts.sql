-- M3.2 Admin accounts.
-- Admins are created only by scripts/create-admin.mjs (service role, run by the operator), never by
-- sign-up. The script marks the new auth user with app_metadata.freight_role = 'admin'.
-- app_metadata (raw_app_meta_data) can only be written with the service role, unlike
-- user_metadata, which anyone can set when they sign up. So this cannot be abused from the app.

create or replace function app.handle_new_user() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  requested text := meta ->> 'role';
  lang text := meta ->> 'preferred_language';
  is_admin boolean := coalesce(new.raw_app_meta_data ->> 'freight_role', '') = 'admin';
begin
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
    -- Admins sign in on the website by email with MFA; they have no phone sign-in (D-04, D-05).
    case when is_admin then null else nullif(trim(coalesce(meta ->> 'phone', new.phone)), '') end,
    case when lang in ('en', 'om', 'am') then lang else null end,
    nullif(trim(meta ->> 'business_name'), '')
  );
  return new;
end;
$$;
