-- M3.3 Driver profiles, vehicle categories, regions and vehicles (ARCHITECTURE.md §3.2).
-- Drivers fill in their details as a draft, then submit for review. Only staff change the
-- approval status (task 3.10). Customers have no access to any of this.

------------------------------------------------------------------------------
-- Lookups (editable by staff with manage_settings)
------------------------------------------------------------------------------
create table public.regions (
  code       text primary key check (code ~ '^[a-z_]+$'),
  sort_order int not null default 0,
  active     boolean not null default true
);
comment on table public.regions is 'Ethiopian regions and chartered cities (names are i18n keys region.<code>). D-55.';

insert into public.regions (code, sort_order) values
  ('addis_ababa', 1), ('afar', 2), ('amhara', 3), ('benishangul_gumuz', 4), ('central_ethiopia', 5),
  ('dire_dawa', 6), ('gambela', 7), ('harari', 8), ('oromia', 9), ('sidama', 10), ('somali', 11),
  ('south_ethiopia', 12), ('south_west_ethiopia', 13), ('tigray', 14);

create table public.vehicle_categories (
  code                text primary key check (code ~ '^[a-z_]+$'),
  typical_capacity_kg numeric(10, 2),
  sort_order          int not null default 0,
  active              boolean not null default true
);
comment on table public.vehicle_categories is
  'Vehicle types (names are i18n keys vehicleCategory.<code>). From the brief: small vans, medium trucks, lorries, other. Matching rules: D-22.';

insert into public.vehicle_categories (code, typical_capacity_kg, sort_order) values
  ('small_van', 1500, 1), ('medium_truck', 8000, 2), ('lorry', 25000, 3), ('other', null, 4);

------------------------------------------------------------------------------
-- Driver profiles
------------------------------------------------------------------------------
create type public.driver_approval_status as enum ('draft', 'pending', 'changes_requested', 'approved', 'suspended', 'rejected');

create table public.driver_profiles (
  user_id                        uuid primary key references public.profiles (id) on delete cascade,
  approval_status                public.driver_approval_status not null default 'draft',
  licence_number                 text check (licence_number is null or char_length(licence_number) between 3 and 40),
  licence_expiry                 date,
  driving_experience_years       int check (driving_experience_years is null or driving_experience_years between 0 and 70),
  freight_experience             text check (freight_experience is null or char_length(freight_experience) <= 1000),
  familiar_regions               text[] not null default '{}',
  familiar_routes                text check (familiar_routes is null or char_length(familiar_routes) <= 1000),
  emergency_contact_name         text check (emergency_contact_name is null or char_length(emergency_contact_name) between 2 and 200),
  emergency_contact_relationship text check (emergency_contact_relationship is null or char_length(emergency_contact_relationship) <= 100),
  emergency_contact_phone        text check (emergency_contact_phone is null or emergency_contact_phone ~ '^\+[1-9][0-9]{7,14}$'),
  submitted_at                   timestamptz,
  approval_checklist             jsonb not null default '{}'::jsonb,
  review_note                    text,
  reviewed_by                    uuid references public.profiles (id) on delete set null,
  reviewed_at                    timestamptz,
  created_at                     timestamptz not null default now(),
  updated_at                     timestamptz not null default now()
);
comment on table public.driver_profiles is 'Driver registration details (brief page 3). Approval fields are staff-only (D-15).';

create trigger driver_profiles_touch before update on public.driver_profiles
  for each row execute function app.touch_updated_at();

-- Regions must exist in the lookup.
create function app.check_driver_regions() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from unnest(new.familiar_regions) r(code)
    where not exists (select 1 from public.regions x where x.code = r.code and x.active)
  ) then
    raise exception 'unknown region' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger driver_profiles_regions before insert or update of familiar_regions on public.driver_profiles
  for each row execute function app.check_driver_regions();

-- Every driver account gets a draft profile straight away (no client insert needed).
create function app.create_driver_profile() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.role = 'driver' then
    insert into public.driver_profiles (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger profiles_create_driver_profile after insert on public.profiles
  for each row execute function app.create_driver_profile();

-- Existing driver accounts (created before this migration).
insert into public.driver_profiles (user_id)
select id from public.profiles where role = 'driver'
on conflict do nothing;

------------------------------------------------------------------------------
-- Vehicles
------------------------------------------------------------------------------
create type public.vehicle_status as enum ('pending', 'approved', 'rejected');

create table public.vehicles (
  id               uuid primary key default gen_random_uuid(),
  driver_id        uuid not null references public.driver_profiles (user_id) on delete cascade,
  category_code    text not null references public.vehicle_categories (code),
  brand            text not null check (char_length(brand) between 1 and 60),
  model            text not null check (char_length(model) between 1 and 60),
  -- Stored upper-case without spaces so the same plate cannot be registered twice.
  plate_number     text not null unique check (plate_number ~ '^[A-Z0-9-]{3,15}$'),
  capacity_kg      numeric(10, 2) not null check (capacity_kg > 0 and capacity_kg <= 100000),
  cargo_length_cm  int check (cargo_length_cm is null or cargo_length_cm between 1 and 3000),
  cargo_width_cm   int check (cargo_width_cm is null or cargo_width_cm between 1 and 500),
  cargo_height_cm  int check (cargo_height_cm is null or cargo_height_cm between 1 and 500),
  odometer         int not null check (odometer >= 0),
  odometer_unit    text not null default 'km' check (odometer_unit in ('km', 'mi')),
  status           public.vehicle_status not null default 'pending',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
comment on table public.vehicles is 'Driver vehicles (brief page 3). Status is staff-only. Count per driver limited by vehicles.max_per_driver (D-14).';
create index vehicles_driver_idx on public.vehicles (driver_id);

create trigger vehicles_touch before update on public.vehicles
  for each row execute function app.touch_updated_at();

create function app.normalise_vehicle() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.plate_number := upper(regexp_replace(new.plate_number, '\s', '', 'g'));
  new.brand := trim(new.brand);
  new.model := trim(new.model);
  return new;
end;
$$;
create trigger vehicles_normalise before insert or update on public.vehicles
  for each row execute function app.normalise_vehicle();

create function app.check_vehicle_limit() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.vehicles where driver_id = new.driver_id)
     >= coalesce((app.setting('vehicles.max_per_driver'))::int, 1) then
    raise exception 'vehicle limit reached' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger vehicles_limit before insert on public.vehicles
  for each row execute function app.check_vehicle_limit();

------------------------------------------------------------------------------
-- Helper: is the current user a driver whose details may still be edited?
------------------------------------------------------------------------------
create function app.driver_can_edit() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.driver_profiles d
    where d.user_id = auth.uid() and d.approval_status in ('draft', 'changes_requested')
  )
$$;

create function app.is_approved_driver() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.driver_profiles d
    join public.profiles p on p.id = d.user_id
    where d.user_id = auth.uid() and p.role = 'driver' and d.approval_status = 'approved'
  )
$$;

revoke execute on function app.driver_can_edit(), app.is_approved_driver() from public, anon;
grant execute on function app.driver_can_edit(), app.is_approved_driver() to authenticated, service_role;

------------------------------------------------------------------------------
-- Privileges and Row Level Security
------------------------------------------------------------------------------
alter table public.regions enable row level security;
alter table public.vehicle_categories enable row level security;
alter table public.driver_profiles enable row level security;
alter table public.vehicles enable row level security;

revoke all on public.regions, public.vehicle_categories, public.driver_profiles, public.vehicles from anon, authenticated;

-- Lookups: any signed-in user reads active rows; staff manage them.
grant select on public.regions, public.vehicle_categories to authenticated;
grant insert, update on public.regions, public.vehicle_categories to authenticated;
create policy regions_select on public.regions for select to authenticated using (active or (select app.is_admin()));
create policy regions_write on public.regions for insert to authenticated with check ((select app.has_perm('manage_settings')));
create policy regions_update on public.regions for update to authenticated using ((select app.has_perm('manage_settings')));
create policy vehicle_categories_select on public.vehicle_categories for select to authenticated using (active or (select app.is_admin()));
create policy vehicle_categories_write on public.vehicle_categories for insert to authenticated with check ((select app.has_perm('manage_settings')));
create policy vehicle_categories_update on public.vehicle_categories for update to authenticated using ((select app.has_perm('manage_settings')));

-- Driver profiles: own row (drivers) or all (staff). No client inserts or deletes.
-- Drivers may edit their details only while draft or changes_requested; never the review fields.
grant select on public.driver_profiles to authenticated;
grant update (
  licence_number, licence_expiry, driving_experience_years, freight_experience, familiar_regions, familiar_routes,
  emergency_contact_name, emergency_contact_relationship, emergency_contact_phone
) on public.driver_profiles to authenticated;

create policy driver_profiles_select on public.driver_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select app.is_admin()));
create policy driver_profiles_update_own on public.driver_profiles for update to authenticated
  using (user_id = (select auth.uid()) and approval_status in ('draft', 'changes_requested'))
  with check (user_id = (select auth.uid()) and approval_status in ('draft', 'changes_requested'));

-- Vehicles: own (drivers) or all (staff). Drivers add/edit/remove their own while their details
-- are editable and the vehicle is not yet approved. Status is staff-only (no column grant).
grant select, delete on public.vehicles to authenticated;
grant insert (driver_id, category_code, brand, model, plate_number, capacity_kg, cargo_length_cm, cargo_width_cm, cargo_height_cm, odometer, odometer_unit)
  on public.vehicles to authenticated;
grant update (category_code, brand, model, plate_number, capacity_kg, cargo_length_cm, cargo_width_cm, cargo_height_cm, odometer, odometer_unit)
  on public.vehicles to authenticated;

create policy vehicles_select on public.vehicles for select to authenticated
  using (driver_id = (select auth.uid()) or (select app.is_admin()));
create policy vehicles_insert_own on public.vehicles for insert to authenticated
  with check (driver_id = (select auth.uid()) and (select app.driver_can_edit()));
create policy vehicles_update_own on public.vehicles for update to authenticated
  using (driver_id = (select auth.uid()) and status <> 'approved' and (select app.driver_can_edit()))
  with check (driver_id = (select auth.uid()));
create policy vehicles_delete_own on public.vehicles for delete to authenticated
  using (driver_id = (select auth.uid()) and status <> 'approved' and (select app.driver_can_edit()));

------------------------------------------------------------------------------
-- RPC: driver submits their registration for review
------------------------------------------------------------------------------
create function public.driver_submit_for_review()
returns public.driver_approval_status
language plpgsql security definer
set search_path = ''
as $$
declare
  d public.driver_profiles;
  missing text[] := '{}';
begin
  select * into d from public.driver_profiles where user_id = auth.uid() for update;
  if not found or app.role() <> 'driver' then
    raise exception 'not a driver' using errcode = 'insufficient_privilege';
  end if;
  if d.approval_status not in ('draft', 'changes_requested') then
    raise exception 'already submitted' using errcode = 'check_violation', hint = 'already_submitted';
  end if;

  if d.licence_number is null then missing := missing || 'licence_number'; end if;
  if d.licence_expiry is null or d.licence_expiry <= current_date then missing := missing || 'licence_expiry'; end if;
  if d.driving_experience_years is null then missing := missing || 'driving_experience_years'; end if;
  if cardinality(d.familiar_regions) = 0 then missing := missing || 'familiar_regions'; end if;
  if d.emergency_contact_name is null or d.emergency_contact_phone is null then missing := missing || 'emergency_contact'; end if;
  if not exists (select 1 from public.vehicles v where v.driver_id = d.user_id) then missing := missing || 'vehicle'; end if;
  -- Required documents (licence, health certificate) are added to this check in task 3.8.

  if cardinality(missing) > 0 then
    raise exception 'registration incomplete: %', array_to_string(missing, ', ')
      using errcode = 'check_violation', hint = 'incomplete', detail = array_to_string(missing, ',');
  end if;

  update public.driver_profiles set approval_status = 'pending', submitted_at = now() where user_id = d.user_id;
  perform app.audit('driver.submit', 'driver_profiles', d.user_id::text, null, '{}'::jsonb);
  return 'pending';
end;
$$;

revoke execute on function public.driver_submit_for_review() from public, anon;
grant execute on function public.driver_submit_for_review() to authenticated;
