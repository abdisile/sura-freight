-- M4.3, M4.6, M4.8 Jobs, bids and assignments (ARCHITECTURE.md §3.4; D-22, D-23, D-24, D-25, D-26).
-- Drivers never see shipments. They see job_posts: a copy holding only what is needed to bid.
-- No customer name, phone, exact address, coordinates, directions, photos or receipts.

------------------------------------------------------------------------------
-- Job posts
------------------------------------------------------------------------------
create type public.job_status as enum ('open', 'closed', 'awarded', 'withdrawn');
create sequence public.job_code_seq;

create table public.job_posts (
  id                         uuid primary key default gen_random_uuid(),
  job_code                   text not null unique,
  shipment_id                uuid not null unique references public.shipments (id) on delete cascade,
  goods_summary              text not null check (char_length(goods_summary) between 3 and 500),
  cargo_category             text not null references public.cargo_categories (code),
  weight_kg                  numeric(12, 2) not null check (weight_kg > 0),
  length_cm                  integer,
  width_cm                   integer,
  height_cm                  integer,
  quantity                   integer not null check (quantity > 0),
  required_vehicle_category  text references public.vehicle_categories (code),
  pickup_region              text not null references public.regions (code),
  pickup_city                text not null,
  delivery_region            text not null references public.regions (code),
  delivery_city              text not null,
  approx_distance_km         integer check (approx_distance_km between 1 and 5000),
  collection_date            date not null,
  collection_window          text not null check (collection_window in ('morning', 'afternoon', 'full_day')),
  bid_deadline               timestamptz not null,
  status                     public.job_status not null default 'open',
  published_by               uuid references public.profiles (id) on delete set null,
  published_at               timestamptz not null default now(),
  closed_at                  timestamptz
);
comment on table public.job_posts is
  'Sanitised, driver-facing copy of a shipment. Never add customer identity, exact address, coordinates, directions, photos or receipts.';
create index job_posts_open_idx on public.job_posts (status, bid_deadline);

------------------------------------------------------------------------------
-- Matching (D-22): an approved vehicle of the required type (any type if none is set) that can
-- carry the weight. matching.mode = "none" switches the vehicle check off.
------------------------------------------------------------------------------
create function app.vehicle_fits_job(p_vehicle_id uuid, p_job_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.vehicles v, public.job_posts j
     where v.id = p_vehicle_id and j.id = p_job_id and v.status = 'approved'
       and (
         coalesce(app.setting('matching.mode') #>> '{}', 'category_and_capacity') = 'none'
         or ((j.required_vehicle_category is null or v.category_code = j.required_vehicle_category) and v.capacity_kg >= j.weight_kg)
       )
  )
$$;

/** The signed-in driver may see this job: approved (D-13 included) with at least one fitting vehicle. */
create function app.driver_eligible_for_job(p_job_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select app.is_approved_driver()
     and exists (select 1 from public.vehicles v where v.driver_id = auth.uid() and app.vehicle_fits_job(v.id, p_job_id))
$$;

/** The signed-in driver may bid on this job with this vehicle right now. */
create function app.can_bid(p_job_id uuid, p_vehicle_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select app.is_approved_driver()
     and exists (select 1 from public.job_posts j where j.id = p_job_id and j.status = 'open' and j.bid_deadline > now())
     and exists (select 1 from public.vehicles v where v.id = p_vehicle_id and v.driver_id = auth.uid())
     and app.vehicle_fits_job(p_vehicle_id, p_job_id)
$$;

revoke execute on function app.vehicle_fits_job(uuid, uuid), app.driver_eligible_for_job(uuid), app.can_bid(uuid, uuid) from public, anon;
grant execute on function app.driver_eligible_for_job(uuid), app.can_bid(uuid, uuid) to authenticated;

------------------------------------------------------------------------------
-- Bids: a driver reads and writes only their own; only staff read all; customers nothing.
------------------------------------------------------------------------------
create type public.bid_status as enum ('submitted', 'withdrawn', 'selected', 'not_selected');

create table public.bids (
  id             uuid primary key default gen_random_uuid(),
  job_post_id    uuid not null references public.job_posts (id) on delete cascade,
  driver_id      uuid not null default auth.uid() references public.driver_profiles (user_id) on delete cascade,
  vehicle_id     uuid not null references public.vehicles (id) on delete cascade,
  price_santim   bigint not null check (price_santim > 0 and price_santim <= 100000000000),
  available_from date not null,
  note           text check (char_length(note) <= 500),
  status         public.bid_status not null default 'submitted',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index bids_one_active_per_driver on public.bids (job_post_id, driver_id) where status <> 'withdrawn';
create index bids_driver_idx on public.bids (driver_id, created_at desc);

------------------------------------------------------------------------------
-- Assignments: the selected driver for a booking. Customers have no access (they never learn
-- the driver's identity); drivers see their own.
------------------------------------------------------------------------------
create type public.assignment_status as enum ('active', 'completed', 'cancelled');

create table public.assignments (
  id                          uuid primary key default gen_random_uuid(),
  shipment_id                 uuid not null references public.shipments (id) on delete cascade,
  job_post_id                 uuid not null references public.job_posts (id) on delete cascade,
  bid_id                      uuid not null unique references public.bids (id) on delete cascade,
  driver_id                   uuid not null references public.driver_profiles (user_id),
  vehicle_id                  uuid not null references public.vehicles (id),
  agreed_driver_price_santim  bigint not null check (agreed_driver_price_santim > 0),
  status                      public.assignment_status not null default 'active',
  created_by                  uuid references public.profiles (id) on delete set null,
  created_at                  timestamptz not null default now()
);
create unique index assignments_one_active_per_shipment on public.assignments (shipment_id) where status = 'active';
create index assignments_driver_idx on public.assignments (driver_id, created_at desc);

------------------------------------------------------------------------------
-- Row Level Security
------------------------------------------------------------------------------
alter table public.job_posts enable row level security;
alter table public.bids enable row level security;
alter table public.assignments enable row level security;
revoke all on public.job_posts, public.bids, public.assignments from anon, authenticated;
revoke all on sequence public.job_code_seq from anon, authenticated;

grant select on public.job_posts to authenticated;
create policy job_posts_select on public.job_posts for select to authenticated
  using (
    (select app.is_admin())
    or (status = 'open' and bid_deadline > now() and app.driver_eligible_for_job(id))
    -- A driver keeps seeing a job they bid on, after it closes.
    or exists (select 1 from public.bids b where b.job_post_id = job_posts.id and b.driver_id = (select auth.uid()))
  );

grant select on public.bids to authenticated;
grant insert (job_post_id, vehicle_id, price_santim, available_from, note) on public.bids to authenticated;
create policy bids_select on public.bids for select to authenticated
  using (driver_id = (select auth.uid()) or (select app.is_admin()));
create policy bids_insert_own on public.bids for insert to authenticated
  with check (driver_id = (select auth.uid()) and status = 'submitted' and app.can_bid(job_post_id, vehicle_id));

grant select on public.assignments to authenticated;
create policy assignments_select on public.assignments for select to authenticated
  using (driver_id = (select auth.uid()) or (select app.is_admin()));

select app.publish_realtime('job_posts', 'bids', 'assignments');

------------------------------------------------------------------------------
-- Staff: publish a job from a request under review (transition 3: under_review → bidding_open)
------------------------------------------------------------------------------
/**
 * p: { goods_summary (required, written by staff, no identifying details), required_vehicle_category?,
 *      approx_distance_km?, bid_deadline? (ISO time; default now + bids.default_deadline_hours) }.
 * Everything else is copied from the booking at area level only.
 */
create function public.admin_publish_job(p_shipment_id uuid, p jsonb) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  s public.shipments;
  job_id uuid;
  deadline timestamptz;
  summary text := trim(coalesce(p ->> 'goods_summary', ''));
  category text := nullif(p ->> 'required_vehicle_category', '');
begin
  if not app.has_perm('manage_jobs') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.shipments where id = p_shipment_id;
  if not found then
    raise exception 'shipment not found' using errcode = 'no_data_found';
  end if;
  if s.status <> 'under_review' then
    raise exception 'only a request under review can be published' using errcode = 'check_violation', hint = 'invalid_transition';
  end if;
  if char_length(summary) < 3 or char_length(summary) > 500 then
    raise exception 'goods summary required' using errcode = 'check_violation', hint = 'summary_required';
  end if;
  if category is not null and not exists (select 1 from public.vehicle_categories c where c.code = category) then
    raise exception 'unknown vehicle category' using errcode = 'check_violation', hint = 'invalid_category';
  end if;
  if coalesce((app.setting('shipments.goods_receipt_required'))::boolean, false)
     and not exists (select 1 from public.shipment_files f where f.shipment_id = s.id and f.kind = 'goods_receipt' and f.status = 'ready') then
    raise exception 'a goods receipt is required' using errcode = 'check_violation', hint = 'receipt_required';
  end if;
  deadline := coalesce((p ->> 'bid_deadline')::timestamptz,
                       now() + make_interval(hours => coalesce((app.setting('bids.default_deadline_hours'))::int, 24)));
  if deadline <= now() + interval '10 minutes' then
    raise exception 'deadline must be in the future' using errcode = 'check_violation', hint = 'deadline_past';
  end if;

  insert into public.job_posts (
    job_code, shipment_id, goods_summary, cargo_category, weight_kg, length_cm, width_cm, height_cm, quantity,
    required_vehicle_category, pickup_region, pickup_city, delivery_region, delivery_city, approx_distance_km,
    collection_date, collection_window, bid_deadline, published_by)
  values (
    'JOB-' || lpad(nextval('public.job_code_seq')::text, 5, '0'), s.id, summary, s.cargo_category, s.weight_kg,
    s.length_cm, s.width_cm, s.height_cm, s.quantity, category, s.pickup_region, s.pickup_city, s.delivery_region,
    s.delivery_city, (p ->> 'approx_distance_km')::int, s.preferred_collection_date, s.preferred_window, deadline, auth.uid())
  returning id into job_id;

  perform app.transition_shipment(s.id, 'bidding_open', 'job published');
  perform app.audit('job.publish', 'job_posts', job_id::text, null, jsonb_build_object('shipment_id', s.id, 'deadline', deadline));
  return job_id;
end;
$$;
revoke execute on function public.admin_publish_job(uuid, jsonb) from public, anon;
grant execute on function public.admin_publish_job(uuid, jsonb) to authenticated;

------------------------------------------------------------------------------
-- Driver: withdraw a bid (D-25: off until approved; bids.allow_withdraw)
------------------------------------------------------------------------------
create function public.driver_withdraw_bid(p_bid_id uuid) returns public.bid_status
language plpgsql security definer
set search_path = ''
as $$
declare
  b public.bids;
begin
  if not coalesce((app.setting('bids.allow_withdraw'))::boolean, false) then
    raise exception 'withdrawing bids is not allowed' using errcode = 'insufficient_privilege', hint = 'withdraw_disabled';
  end if;
  select * into b from public.bids where id = p_bid_id and driver_id = auth.uid() for update;
  if not found or b.status <> 'submitted'
     or not exists (select 1 from public.job_posts j where j.id = b.job_post_id and j.status = 'open' and j.bid_deadline > now()) then
    raise exception 'this bid can no longer be withdrawn' using errcode = 'check_violation', hint = 'not_withdrawable';
  end if;
  update public.bids set status = 'withdrawn', updated_at = now() where id = b.id;
  perform app.audit('bid.withdraw', 'bids', b.id::text, null, '{}'::jsonb);
  return 'withdrawn';
end;
$$;
revoke execute on function public.driver_withdraw_bid(uuid) from public, anon;
grant execute on function public.driver_withdraw_bid(uuid) to authenticated;

------------------------------------------------------------------------------
-- Staff: select a driver (transition 4: bidding_open → driver_selected)
------------------------------------------------------------------------------
create function public.admin_select_driver(p_bid_id uuid) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  b public.bids;
  j public.job_posts;
  assignment_id uuid;
  other record;
begin
  if not app.has_perm('manage_jobs') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select * into b from public.bids where id = p_bid_id for update;
  if not found or b.status <> 'submitted' then
    raise exception 'this bid cannot be selected' using errcode = 'check_violation', hint = 'bid_not_available';
  end if;
  select * into j from public.job_posts where id = b.job_post_id for update;
  if j.status <> 'open' then
    raise exception 'this job is no longer open' using errcode = 'check_violation', hint = 'job_not_open';
  end if;
  -- The driver and vehicle must still qualify at the moment of selection (D-13, D-22).
  if not app.driver_is_approved(b.driver_id) then
    raise exception 'driver is no longer approved' using errcode = 'check_violation', hint = 'driver_not_eligible';
  end if;
  if not app.vehicle_fits_job(b.vehicle_id, j.id) then
    raise exception 'vehicle no longer fits this job' using errcode = 'check_violation', hint = 'vehicle_not_eligible';
  end if;

  insert into public.assignments (shipment_id, job_post_id, bid_id, driver_id, vehicle_id, agreed_driver_price_santim, created_by)
  values (j.shipment_id, j.id, b.id, b.driver_id, b.vehicle_id, b.price_santim, auth.uid())
  returning id into assignment_id;

  update public.bids set status = 'selected', updated_at = now() where id = b.id;
  for other in
    update public.bids set status = 'not_selected', updated_at = now()
     where job_post_id = j.id and id <> b.id and status = 'submitted'
    returning driver_id
  loop
    perform app.notify(other.driver_id, 'bid.not_selected', 'notify.bidNotSelected', jsonb_build_object('job_code', j.job_code));
  end loop;
  update public.job_posts set status = 'awarded', closed_at = now() where id = j.id;

  perform app.transition_shipment(j.shipment_id, 'driver_selected', 'driver selected');
  perform app.notify(b.driver_id, 'bid.selected', 'notify.bidSelected', jsonb_build_object('job_code', j.job_code));
  perform app.audit('job.select_driver', 'job_posts', j.id::text, null,
                    jsonb_build_object('bid_id', b.id, 'assignment_id', assignment_id, 'price_santim', b.price_santim));
  return assignment_id;
end;
$$;
revoke execute on function public.admin_select_driver(uuid) from public, anon;
grant execute on function public.admin_select_driver(uuid) to authenticated;
