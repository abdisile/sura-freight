-- M3.11 Customer shipment requests (ARCHITECTURE.md §3.3, §4, §5; D-16, D-17, D-18, D-19, D-28, D-59).
-- Drivers have NO access to this table at all: there is no policy for them (CLAUDE.md).

------------------------------------------------------------------------------
-- Settings for open decisions
------------------------------------------------------------------------------
insert into public.app_settings (key, value, is_public, decision_ref, description) values
  ('shipments.min_lead_hours',          '24',    true, 'D-18', 'Earliest preferred collection: this many hours from now'),
  ('reference.prefix',                  '"FE"',  true, 'D-28', 'Prefix of booking references'),
  ('uploads.max_goods_photos',          '8',     true, 'D-12', 'Maximum goods photos per shipment'),
  ('uploads.max_goods_receipts',        '3',     true, 'D-12', 'Maximum goods receipt files per shipment'),
  ('shipments.goods_receipt_required',  'false', true, 'D-59', 'A goods receipt must be uploaded before staff publish the job')
on conflict (key) do nothing;

------------------------------------------------------------------------------
-- Booking states and allowed transitions (§4). Only "submitted" is reachable in M3; the rest
-- arrive with their RPCs. Every change goes through a function that checks this table.
------------------------------------------------------------------------------
create type public.booking_status as enum (
  'submitted', 'under_review', 'bidding_open', 'driver_selected', 'quoted', 'awaiting_payment',
  'payment_review', 'paid', 'advance_paid', 'collected', 'in_transit', 'delivery_review', 'delivered', 'settled'
);

create table public.allowed_transitions (
  from_status public.booking_status,              -- null = a new booking
  to_status   public.booking_status not null,
  actor       public.app_role not null,
  permission  public.staff_permission,            -- for admin steps that need a specific permission
  rpc         text not null,
  primary key (to_status, actor, rpc)
);
comment on table public.allowed_transitions is 'The booking state machine (ARCHITECTURE.md §4). Anything not listed is refused.';
insert into public.allowed_transitions (from_status, to_status, actor, permission, rpc) values
  (null,               'submitted',        'customer', null,               'customer_submit_shipment'),
  ('submitted',        'under_review',     'admin',    'review_shipments', 'admin_start_review'),
  ('under_review',     'bidding_open',     'admin',    'manage_jobs',      'admin_publish_job'),
  ('bidding_open',     'driver_selected',  'admin',    'manage_jobs',      'admin_select_driver'),
  ('driver_selected',  'quoted',           'admin',    'manage_jobs',      'admin_send_quote'),
  ('quoted',           'awaiting_payment', 'customer', null,               'customer_accept_quote'),
  ('awaiting_payment', 'payment_review',   'customer', null,               'customer_submit_payment'),
  ('payment_review',   'paid',             'admin',    'verify_payments',  'admin_verify_payment'),
  ('payment_review',   'awaiting_payment', 'admin',    'verify_payments',  'admin_verify_payment'),
  ('paid',             'advance_paid',     'admin',    'record_payouts',   'admin_record_advance'),
  ('advance_paid',     'collected',        'driver',   null,               'driver_confirm_collection'),
  ('collected',        'in_transit',       'driver',   null,               'driver_start_journey'),
  ('in_transit',       'delivery_review',  'driver',   null,               'driver_submit_delivery'),
  ('delivery_review',  'delivered',        'admin',    'review_shipments', 'confirm_delivery'),
  ('delivery_review',  'in_transit',       'admin',    'review_shipments', 'confirm_delivery'),
  ('delivered',        'settled',          'admin',    'record_payouts',   'admin_record_settlement');

------------------------------------------------------------------------------
-- Cargo categories (D-19)
------------------------------------------------------------------------------
create table public.cargo_categories (
  code       text primary key check (code ~ '^[a-z_]+$'),
  allowed    boolean not null default true,
  active     boolean not null default true,
  sort_order int not null default 0
);
comment on table public.cargo_categories is 'PLACEHOLDER(D-19): placeholder categories until the owner and legal adviser provide the cargo rules.';
insert into public.cargo_categories (code, allowed, sort_order) values
  ('general_goods', true, 10),
  ('agricultural_produce', true, 20),
  ('construction_materials', true, 30),
  ('household_furniture', true, 40),
  ('packaged_food_drinks', true, 50),
  ('electronics', true, 60),
  ('machinery_parts', true, 70),
  ('hazardous_materials', false, 900),
  ('live_animals', false, 910);

------------------------------------------------------------------------------
-- Reference numbers (D-28): FE-YYMM-NNNNN-K. K is a check letter that catches a mistyped digit
-- or two swapped neighbouring digits in a transfer note. Mirrored in packages/shared (reference.ts).
------------------------------------------------------------------------------
create sequence public.shipment_reference_seq;

create function app.reference_check_char(digits text) returns text
language sql immutable
set search_path = ''
as $$
  select substr('ABCDEFGHJKLMNPQRSTUVWXY',
    (coalesce(sum(substr(digits, i, 1)::int * i), 0) % 23)::int + 1, 1)
  from generate_series(1, length(digits)) as i
$$;

create function app.next_shipment_reference() returns text
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  yymm text := to_char(now() at time zone 'Africa/Addis_Ababa', 'YYMM');
  num  text := lpad(nextval('public.shipment_reference_seq')::text, 5, '0');
  prefix text := coalesce(app.setting('reference.prefix') #>> '{}', 'FE');
begin
  return prefix || '-' || yymm || '-' || num || '-' || app.reference_check_char(yymm || num);
end;
$$;
revoke execute on function app.reference_check_char(text), app.next_shipment_reference() from public, anon, authenticated;

------------------------------------------------------------------------------
-- Shipments
------------------------------------------------------------------------------
create table public.shipments (
  id                        uuid primary key default gen_random_uuid(),
  reference                 text not null unique,
  customer_id               uuid not null references public.profiles (id) on delete restrict,
  status                    public.booking_status not null default 'submitted',
  goods_description         text not null check (char_length(goods_description) between 3 and 1000),
  cargo_category            text not null references public.cargo_categories (code),
  weight_kg                 numeric(12, 2) not null check (weight_kg > 0 and weight_kg <= 100000),
  length_cm                 integer check (length_cm between 1 and 10000),
  width_cm                  integer check (width_cm between 1 and 10000),
  height_cm                 integer check (height_cm between 1 and 10000),
  quantity                  integer not null check (quantity between 1 and 100000),
  handling_notes            text check (char_length(handling_notes) <= 1000),
  pickup_maps_url           text check (char_length(pickup_maps_url) <= 500),
  pickup_lat                numeric(9, 6) check (pickup_lat between -90 and 90),
  pickup_lng                numeric(9, 6) check (pickup_lng between -180 and 180),
  pickup_directions         text check (char_length(pickup_directions) <= 1000),
  pickup_region             text not null references public.regions (code),
  pickup_city               text not null check (char_length(pickup_city) between 2 and 100),
  delivery_maps_url         text check (char_length(delivery_maps_url) <= 500),
  delivery_lat              numeric(9, 6) check (delivery_lat between -90 and 90),
  delivery_lng              numeric(9, 6) check (delivery_lng between -180 and 180),
  delivery_directions       text check (char_length(delivery_directions) <= 1000),
  delivery_region           text not null references public.regions (code),
  delivery_city             text not null check (char_length(delivery_city) between 2 and 100),
  coords_missing            boolean not null default false,
  preferred_collection_date date not null,
  preferred_window          text not null check (preferred_window in ('morning', 'afternoon', 'full_day')),
  entitlement_confirmed     boolean not null check (entitlement_confirmed),
  admin_note                text,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  check ((pickup_lat is null) = (pickup_lng is null)),
  check ((delivery_lat is null) = (delivery_lng is null))
);
create index shipments_customer_idx on public.shipments (customer_id, created_at desc);
create index shipments_status_idx on public.shipments (status, created_at);

create table public.shipment_status_history (
  id          bigint generated always as identity primary key,
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  from_status public.booking_status,
  to_status   public.booking_status not null,
  actor_id    uuid,
  actor_role  public.app_role,
  reason      text,
  at          timestamptz not null default now()
);
create index shipment_status_history_idx on public.shipment_status_history (shipment_id, at);
create trigger shipment_status_history_append_only before update or delete on public.shipment_status_history
  for each row execute function app.forbid_change();

create type public.shipment_file_kind as enum ('goods_photo', 'goods_receipt');
create type public.file_status as enum ('pending_scan', 'ready', 'rejected');

create table public.shipment_files (
  id           uuid primary key default gen_random_uuid(),
  shipment_id  uuid not null references public.shipments (id) on delete cascade,
  kind         public.shipment_file_kind not null,
  bucket       text not null check (bucket in ('shipment-photos', 'goods-receipts')),
  storage_path text not null unique,
  mime_type    text not null,
  size_bytes   bigint not null check (size_bytes > 0),
  status       public.file_status not null default 'ready',
  created_at   timestamptz not null default now(),
  check ((kind = 'goods_photo') = (bucket = 'shipment-photos'))
);
create index shipment_files_shipment_idx on public.shipment_files (shipment_id, kind);

------------------------------------------------------------------------------
-- Row Level Security. Customers: own rows only. Admins: all. Drivers: nothing (no policy).
------------------------------------------------------------------------------
alter table public.allowed_transitions enable row level security;
alter table public.cargo_categories enable row level security;
alter table public.shipments enable row level security;
alter table public.shipment_status_history enable row level security;
alter table public.shipment_files enable row level security;
revoke all on public.allowed_transitions, public.cargo_categories, public.shipments,
  public.shipment_status_history, public.shipment_files from anon, authenticated;
revoke all on sequence public.shipment_reference_seq from anon, authenticated;

grant select on public.allowed_transitions to authenticated;
create policy allowed_transitions_select on public.allowed_transitions for select to authenticated
  using ((select app.is_admin()));

grant select, insert, update on public.cargo_categories to authenticated;
create policy cargo_categories_select on public.cargo_categories for select to authenticated
  using (active or (select app.is_admin()));
create policy cargo_categories_insert on public.cargo_categories for insert to authenticated
  with check ((select app.has_perm('manage_settings')));
create policy cargo_categories_update on public.cargo_categories for update to authenticated
  using ((select app.has_perm('manage_settings')));

-- No insert/update/delete privileges: changes go through RPCs only.
grant select on public.shipments to authenticated;
create policy shipments_select on public.shipments for select to authenticated
  using (customer_id = (select auth.uid()) or (select app.is_admin()));

grant select on public.shipment_status_history to authenticated;
create policy shipment_status_history_select on public.shipment_status_history for select to authenticated
  using ((select app.is_admin()));

grant select on public.shipment_files to authenticated;
create policy shipment_files_select on public.shipment_files for select to authenticated
  using ((select app.is_admin())
         or exists (select 1 from public.shipments s where s.id = shipment_id and s.customer_id = (select auth.uid())));

------------------------------------------------------------------------------
-- Storage: goods photos and receipts. Path: <shipment id>/<random>.<ext>
------------------------------------------------------------------------------
/** True when the caller owns this shipment (and, if asked, it can still take new files). */
create function app.customer_owns_shipment(p_shipment_id text, p_editable boolean default false) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.shipments s
     where s.id::text = p_shipment_id and s.customer_id = auth.uid()
       and (not p_editable or s.status = 'submitted')
  )
$$;
revoke execute on function app.customer_owns_shipment(text, boolean) from public, anon;
grant execute on function app.customer_owns_shipment(text, boolean) to authenticated;

create policy shipment_files_upload_own on storage.objects for insert to authenticated
  with check (bucket_id in ('shipment-photos', 'goods-receipts')
              and app.customer_owns_shipment((storage.foldername(name))[1], true));
create policy shipment_files_read on storage.objects for select to authenticated
  using (bucket_id in ('shipment-photos', 'goods-receipts')
         and (app.customer_owns_shipment((storage.foldername(name))[1]) or (select app.is_admin())));
create policy shipment_files_delete_own on storage.objects for delete to authenticated
  using (bucket_id in ('shipment-photos', 'goods-receipts')
         and app.customer_owns_shipment((storage.foldername(name))[1], true)
         and not exists (select 1 from public.shipment_files f where f.storage_path = name));

------------------------------------------------------------------------------
-- RPC: submit a shipment request (transition 1: new → submitted)
------------------------------------------------------------------------------
create function app.coords_from_maps_url(url text) returns numeric[]
language sql immutable
set search_path = ''
as $$
  -- Only obvious "@lat,lng" or "q=lat,lng" patterns (D-17); anything else stays "coordinates missing".
  select case when m is null then null else array[m[1]::numeric, m[2]::numeric] end
  from (select regexp_match(coalesce(url, ''), '(?:@|[?&](?:q|query|ll)=)(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)') as m) x
$$;

/**
 * Creates a shipment request for the signed-in customer. The client sends what the form collected;
 * the server checks everything again, fills the status and reference itself and records history.
 * Returns the new id and reference.
 */
create function public.customer_submit_shipment(p jsonb)
returns table (id uuid, reference text)
language plpgsql security definer
set search_path = ''
as $$
declare
  s public.shipments;
  coords numeric[];
  lead_hours int := coalesce((app.setting('shipments.min_lead_hours'))::int, 24);
  earliest date := ((now() + make_interval(hours => lead_hours)) at time zone 'Africa/Addis_Ababa')::date;
begin
  if app.role() is distinct from 'customer' then
    raise exception 'only customers can request shipments' using errcode = 'insufficient_privilege';
  end if;
  if coalesce((p ->> 'entitlement_confirmed')::boolean, false) is not true then
    raise exception 'entitlement not confirmed' using errcode = 'check_violation', hint = 'entitlement_required';
  end if;
  if not exists (select 1 from public.cargo_categories c where c.code = p ->> 'cargo_category' and c.allowed and c.active) then
    raise exception 'cargo category not allowed' using errcode = 'check_violation', hint = 'cargo_not_allowed';
  end if;
  if (p ->> 'preferred_collection_date')::date < earliest then
    raise exception 'collection date too soon' using errcode = 'check_violation', hint = 'date_too_soon';
  end if;
  if coalesce(p ->> 'pickup_maps_url', '') !~ '^(https?://\S+)?$' or coalesce(p ->> 'delivery_maps_url', '') !~ '^(https?://\S+)?$' then
    raise exception 'maps link must be a web address' using errcode = 'check_violation', hint = 'invalid_maps_url';
  end if;

  s.goods_description := trim(p ->> 'goods_description');
  s.cargo_category := p ->> 'cargo_category';
  s.weight_kg := (p ->> 'weight_kg')::numeric;
  s.length_cm := (p ->> 'length_cm')::int;
  s.width_cm := (p ->> 'width_cm')::int;
  s.height_cm := (p ->> 'height_cm')::int;
  s.quantity := coalesce((p ->> 'quantity')::int, 1);
  s.handling_notes := nullif(trim(p ->> 'handling_notes'), '');
  s.pickup_maps_url := nullif(trim(p ->> 'pickup_maps_url'), '');
  s.pickup_lat := (p ->> 'pickup_lat')::numeric;
  s.pickup_lng := (p ->> 'pickup_lng')::numeric;
  s.pickup_directions := nullif(trim(p ->> 'pickup_directions'), '');
  s.pickup_region := p ->> 'pickup_region';
  s.pickup_city := trim(p ->> 'pickup_city');
  s.delivery_maps_url := nullif(trim(p ->> 'delivery_maps_url'), '');
  s.delivery_lat := (p ->> 'delivery_lat')::numeric;
  s.delivery_lng := (p ->> 'delivery_lng')::numeric;
  s.delivery_directions := nullif(trim(p ->> 'delivery_directions'), '');
  s.delivery_region := p ->> 'delivery_region';
  s.delivery_city := trim(p ->> 'delivery_city');
  s.preferred_collection_date := (p ->> 'preferred_collection_date')::date;
  s.preferred_window := p ->> 'preferred_window';

  -- Coordinates: explicit ones win; otherwise only an obvious pattern in the maps link.
  if s.pickup_lat is null then
    coords := app.coords_from_maps_url(s.pickup_maps_url);
    s.pickup_lat := coords[1]; s.pickup_lng := coords[2];
  end if;
  if s.delivery_lat is null then
    coords := app.coords_from_maps_url(s.delivery_maps_url);
    s.delivery_lat := coords[1]; s.delivery_lng := coords[2];
  end if;
  s.coords_missing := s.pickup_lat is null or s.delivery_lat is null;

  s.id := gen_random_uuid();
  s.reference := app.next_shipment_reference();
  s.customer_id := auth.uid();
  s.status := 'submitted';
  s.entitlement_confirmed := true;
  s.created_at := now();
  s.updated_at := now();
  insert into public.shipments select s.*;

  insert into public.shipment_status_history (shipment_id, from_status, to_status, actor_id, actor_role)
  values (s.id, null, 'submitted', auth.uid(), 'customer');
  perform app.audit('shipment.submit', 'shipments', s.id::text, null,
                    jsonb_build_object('reference', s.reference, 'coords_missing', s.coords_missing));
  return query select s.id, s.reference;
end;
$$;
revoke execute on function public.customer_submit_shipment(jsonb) from public, anon;
grant execute on function public.customer_submit_shipment(jsonb) to authenticated;

------------------------------------------------------------------------------
-- Record an uploaded goods photo or receipt (called only by upload-finalise)
------------------------------------------------------------------------------
create function public.finalise_shipment_file(p_customer_id uuid, p_bucket text, p_storage_path text, p_detected_mime text)
returns table (id uuid, status public.file_status)
language plpgsql security definer
set search_path = ''
as $$
declare
  shipment public.shipments;
  obj record;
  existing record;
  file_kind public.shipment_file_kind;
  max_files int;
  new_id uuid;
  new_status public.file_status;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_bucket not in ('shipment-photos', 'goods-receipts') then
    raise exception 'wrong bucket' using errcode = 'check_violation', hint = 'wrong_folder';
  end if;
  file_kind := case p_bucket when 'shipment-photos' then 'goods_photo' else 'goods_receipt' end;

  select * into shipment from public.shipments s where s.id::text = split_part(p_storage_path, '/', 1) for update;
  if not found or shipment.customer_id <> p_customer_id then
    raise exception 'wrong folder' using errcode = 'check_violation', hint = 'wrong_folder';
  end if;

  select f.id, f.status into existing from public.shipment_files f where f.storage_path = p_storage_path;
  if found then
    return query select existing.id, existing.status;
    return;
  end if;
  if shipment.status <> 'submitted' then
    raise exception 'shipment can no longer take files' using errcode = 'check_violation', hint = 'not_editable';
  end if;

  max_files := coalesce((app.setting(case file_kind when 'goods_photo' then 'uploads.max_goods_photos' else 'uploads.max_goods_receipts' end))::int, 8);
  if (select count(*) from public.shipment_files f where f.shipment_id = shipment.id and f.kind = file_kind) >= max_files then
    raise exception 'too many files' using errcode = 'check_violation', hint = 'too_many_files';
  end if;

  select o.metadata ->> 'mimetype' as mime, (o.metadata ->> 'size')::bigint as size
    into obj
    from storage.objects o
   where o.bucket_id = p_bucket and o.name = p_storage_path and o.owner_id = p_customer_id::text;
  if not found then
    raise exception 'file not found' using errcode = 'no_data_found', hint = 'file_missing';
  end if;
  if p_detected_mime is null or p_detected_mime is distinct from obj.mime then
    raise exception 'file content does not match its type' using errcode = 'check_violation', hint = 'type_mismatch';
  end if;
  if obj.size is null or obj.size <= 0 or obj.size > coalesce((app.setting('uploads.max_bytes'))::bigint, 10485760) then
    raise exception 'file too large' using errcode = 'check_violation', hint = 'too_large';
  end if;

  new_status := case when coalesce((app.setting('uploads.scan_required'))::boolean, true) then 'pending_scan' else 'ready' end;
  insert into public.shipment_files (shipment_id, kind, bucket, storage_path, mime_type, size_bytes, status)
  values (shipment.id, file_kind, p_bucket, p_storage_path, obj.mime, obj.size, new_status)
  returning shipment_files.id into new_id;

  insert into public.audit_log (actor_id, actor_role, action, entity, entity_id, details)
  values (p_customer_id, 'customer', 'shipment_file.add', 'shipments', shipment.id::text,
          jsonb_build_object('kind', file_kind, 'size', obj.size, 'mime', obj.mime, 'file_id', new_id));
  return query select new_id, new_status;
end;
$$;
revoke execute on function public.finalise_shipment_file(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.finalise_shipment_file(uuid, text, text, text) to service_role;
