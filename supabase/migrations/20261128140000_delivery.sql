-- M6 Delivery: details released to the driver (D-39), collection and journey, live location
-- (D-44), delivery evidence and confirmation (D-40), settlement. ARCHITECTURE.md §3.4, §3.6.

------------------------------------------------------------------------------
-- Release condition (D-39 approved): exact details only to the selected driver, only once the
-- booking has reached release.driver_details_after ("paid"). booking_status values are declared in
-- lifecycle order, so ">=" means "at or after".
------------------------------------------------------------------------------
create function app.details_released(p_shipment_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.shipments s
     where s.id = p_shipment_id
       and s.status >= coalesce(app.setting('release.driver_details_after') #>> '{}', 'paid')::public.booking_status
  )
$$;
revoke execute on function app.details_released(uuid) from public, anon, authenticated;

/** The caller's active assignment with this id, or nothing. */
create function app.my_assignment(p_assignment_id uuid) returns public.assignments
language sql stable security definer
set search_path = ''
as $$ select a.* from public.assignments a where a.id = p_assignment_id and a.driver_id = auth.uid() and a.status in ('active', 'completed') $$;
revoke execute on function app.my_assignment(uuid) from public, anon, authenticated;

------------------------------------------------------------------------------
-- Journey events
------------------------------------------------------------------------------
create type public.journey_event_type as enum (
  'collected', 'journey_started', 'delivery_submitted', 'delivery_confirmed', 'delivery_rejected', 'note'
);

create table public.journey_events (
  id             bigint generated always as identity primary key,
  assignment_id  uuid not null references public.assignments (id) on delete cascade,
  shipment_id    uuid not null references public.shipments (id) on delete cascade,
  type           public.journey_event_type not null,
  note           text check (char_length(note) <= 1000),
  actor_id       uuid,
  at             timestamptz not null default now()
);
create index journey_events_shipment_idx on public.journey_events (shipment_id, at);

alter table public.journey_events enable row level security;
revoke all on public.journey_events from anon, authenticated;
grant select on public.journey_events to authenticated;
create policy journey_events_select on public.journey_events for select to authenticated
  using ((select app.is_admin())
         or exists (select 1 from public.assignments a where a.id = assignment_id and a.driver_id = (select auth.uid())));

------------------------------------------------------------------------------
-- Live location (D-44). Inserts only by the assigned driver while the goods are collected or on
-- the road: sharing stops on the server at delivery, whatever the app does.
------------------------------------------------------------------------------
alter table public.shipments add column last_location_at timestamptz;

create table public.location_updates (
  id             bigint generated always as identity primary key,
  assignment_id  uuid not null references public.assignments (id) on delete cascade,
  shipment_id    uuid not null references public.shipments (id) on delete cascade,
  driver_id      uuid not null default auth.uid() references public.driver_profiles (user_id) on delete cascade,
  lat            numeric(9, 6) not null check (lat between -90 and 90),
  lng            numeric(9, 6) not null check (lng between -180 and 180),
  accuracy_m     numeric(8, 1) check (accuracy_m >= 0),
  speed_mps      numeric(6, 2) check (speed_mps >= 0),
  heading        numeric(5, 1) check (heading between 0 and 360),
  recorded_at    timestamptz not null,
  received_at    timestamptz not null default now(),
  check (recorded_at <= received_at + interval '2 minutes' and recorded_at >= received_at - interval '2 days')
);
create index location_updates_shipment_idx on public.location_updates (shipment_id, recorded_at desc);

/** The caller is the active assigned driver and the booking is collected or in transit. */
create function app.can_track(p_assignment_id uuid, p_shipment_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assignments a join public.shipments s on s.id = a.shipment_id
     where a.id = p_assignment_id and a.shipment_id = p_shipment_id and a.driver_id = auth.uid()
       and a.status = 'active' and s.status in ('collected', 'in_transit')
  )
$$;
revoke execute on function app.can_track(uuid, uuid) from public, anon;
grant execute on function app.can_track(uuid, uuid) to authenticated;

alter table public.location_updates enable row level security;
revoke all on public.location_updates from anon, authenticated;
grant select on public.location_updates to authenticated;
grant insert (assignment_id, shipment_id, lat, lng, accuracy_m, speed_mps, heading, recorded_at) on public.location_updates to authenticated;
-- Customers read only the latest position, through shipment_latest_location() (no driver identity).
create policy location_updates_select on public.location_updates for select to authenticated
  using (driver_id = (select auth.uid()) or (select app.is_admin()));
create policy location_updates_insert on public.location_updates for insert to authenticated
  with check (driver_id = (select auth.uid()) and app.can_track(assignment_id, shipment_id));

/** Keeps shipments.last_location_at current: the customer's screen hears this change live. */
create function app.note_latest_location() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.shipments set last_location_at = new.recorded_at
   where id = new.shipment_id and (last_location_at is null or last_location_at < new.recorded_at);
  return null;
end;
$$;
create trigger location_updates_note_latest after insert on public.location_updates
  for each row execute function app.note_latest_location();

/** Latest position for the customer (own booking) or staff, only while tracking applies. */
create function public.shipment_latest_location(p_shipment_id uuid)
returns table (lat numeric, lng numeric, accuracy_m numeric, recorded_at timestamptz, is_stale boolean)
language sql stable security definer
set search_path = ''
as $$
  select l.lat, l.lng, l.accuracy_m, l.recorded_at,
         l.recorded_at < now() - make_interval(secs => coalesce((app.setting('tracking.stale_after_s'))::int, 600))
    from public.location_updates l
    join public.shipments s on s.id = l.shipment_id
   where l.shipment_id = p_shipment_id
     and s.status in ('collected', 'in_transit', 'delivery_review')
     and (s.customer_id = auth.uid() or app.is_admin())
   order by l.recorded_at desc
   limit 1
$$;
revoke execute on function public.shipment_latest_location(uuid) from public, anon;
grant execute on function public.shipment_latest_location(uuid) to authenticated;

-- Retention (D-44): positions of settled bookings are deleted tracking.retention_days after
-- settlement. The setting is null (keep) until Legal confirms a period.
create function app.purge_old_locations() returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  days int := (app.setting('tracking.retention_days') #>> '{}')::int;
  removed int := 0;
begin
  if days is null then
    return 0;
  end if;
  delete from public.location_updates l
   using public.shipment_status_history h
   where h.shipment_id = l.shipment_id and h.to_status = 'settled' and h.at < now() - make_interval(days => days);
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke execute on function app.purge_old_locations() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    if exists (select 1 from cron.job where jobname = 'purge-old-locations') then
      perform cron.unschedule('purge-old-locations');
    end if;
    perform cron.schedule('purge-old-locations', '17 3 * * *', 'select app.purge_old_locations()');
  end if;
end $$;

------------------------------------------------------------------------------
-- Delivery evidence (D-40). Bucket delivery-evidence, path <assignment id>/<random>.<ext>.
------------------------------------------------------------------------------
create table public.delivery_evidence (
  id             uuid primary key default gen_random_uuid(),
  assignment_id  uuid not null references public.assignments (id) on delete cascade,
  shipment_id    uuid not null references public.shipments (id) on delete cascade,
  storage_path   text not null unique,
  mime_type      text not null,
  size_bytes     bigint not null check (size_bytes > 0),
  status         public.file_status not null default 'ready',
  created_at     timestamptz not null default now()
);
alter table public.shipments add column delivery_recipient text check (char_length(delivery_recipient) <= 100);

alter table public.delivery_evidence enable row level security;
revoke all on public.delivery_evidence from anon, authenticated;
grant select on public.delivery_evidence to authenticated;
create policy delivery_evidence_select on public.delivery_evidence for select to authenticated
  using ((select app.is_admin())
         or exists (select 1 from public.assignments a where a.id = assignment_id and a.driver_id = (select auth.uid())));

create function app.driver_in_transit(p_assignment_id text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assignments a join public.shipments s on s.id = a.shipment_id
     where a.id::text = p_assignment_id and a.driver_id = auth.uid() and a.status = 'active' and s.status = 'in_transit'
  )
$$;
create function app.driver_owns_assignment(p_assignment_id text) returns boolean
language sql stable security definer
set search_path = ''
as $$ select exists (select 1 from public.assignments a where a.id::text = p_assignment_id and a.driver_id = auth.uid()) $$;
revoke execute on function app.driver_in_transit(text), app.driver_owns_assignment(text) from public, anon;
grant execute on function app.driver_in_transit(text), app.driver_owns_assignment(text) to authenticated;

create policy delivery_evidence_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'delivery-evidence' and app.driver_in_transit((storage.foldername(name))[1]));
create policy delivery_evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'delivery-evidence'
         and (app.driver_owns_assignment((storage.foldername(name))[1]) or (select app.is_admin())));

/** Records a delivery photo (called only by upload-finalise after the file-type check). */
create function public.finalise_delivery_evidence(p_driver_id uuid, p_storage_path text, p_detected_mime text)
returns table (id uuid, status public.file_status)
language plpgsql security definer
set search_path = ''
as $$
declare
  a public.assignments;
  obj record;
  existing record;
  new_id uuid;
  new_status public.file_status;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select * into a from public.assignments x where x.id::text = split_part(p_storage_path, '/', 1);
  if not found or a.driver_id <> p_driver_id then
    raise exception 'wrong folder' using errcode = 'check_violation', hint = 'wrong_folder';
  end if;
  select e.id, e.status into existing from public.delivery_evidence e where e.storage_path = p_storage_path;
  if found then
    return query select existing.id, existing.status;
    return;
  end if;
  if not exists (select 1 from public.shipments s where s.id = a.shipment_id and s.status = 'in_transit') then
    raise exception 'not in transit' using errcode = 'check_violation', hint = 'not_editable';
  end if;
  if (select count(*) from public.delivery_evidence e where e.assignment_id = a.id) >= 8 then
    raise exception 'too many files' using errcode = 'check_violation', hint = 'too_many_files';
  end if;
  select o.metadata ->> 'mimetype' as mime, (o.metadata ->> 'size')::bigint as size into obj
    from storage.objects o
   where o.bucket_id = 'delivery-evidence' and o.name = p_storage_path and o.owner_id = p_driver_id::text;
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
  insert into public.delivery_evidence (assignment_id, shipment_id, storage_path, mime_type, size_bytes, status)
  values (a.id, a.shipment_id, p_storage_path, obj.mime, obj.size, new_status)
  returning delivery_evidence.id into new_id;
  insert into public.audit_log (actor_id, actor_role, action, entity, entity_id, details)
  values (p_driver_id, 'driver', 'delivery_evidence.add', 'shipments', a.shipment_id::text, jsonb_build_object('evidence_id', new_id));
  return query select new_id, new_status;
end;
$$;
revoke execute on function public.finalise_delivery_evidence(uuid, text, text) from public, anon, authenticated;
grant execute on function public.finalise_delivery_evidence(uuid, text, text) to service_role;

------------------------------------------------------------------------------
-- Driver: details of their assignment. Area level always; exact places, directions, handling
-- notes and goods receipts only after the release condition. Never customer name or phone:
-- the business support contact is returned instead.
------------------------------------------------------------------------------
create function public.driver_assignment_details(p_assignment_id uuid) returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  a public.assignments;
  s public.shipments;
  j public.job_posts;
  released boolean;
begin
  a := app.my_assignment(p_assignment_id);
  if a.id is null then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.shipments where id = a.shipment_id;
  select * into j from public.job_posts where id = a.job_post_id;
  released := app.details_released(s.id);
  return jsonb_build_object(
    'assignment_id', a.id,
    'shipment_id', s.id,
    'job_code', j.job_code,
    'status', s.status,
    'assignment_status', a.status,
    'released', released,
    'goods_summary', j.goods_summary,
    'cargo_category', j.cargo_category,
    'weight_kg', j.weight_kg,
    'quantity', j.quantity,
    'collection_date', j.collection_date,
    'collection_window', j.collection_window,
    'handling_notes', case when released then s.handling_notes end,
    'pickup', jsonb_build_object('region', s.pickup_region, 'city', s.pickup_city)
      || case when released then jsonb_build_object('lat', s.pickup_lat, 'lng', s.pickup_lng, 'maps_url', s.pickup_maps_url, 'directions', s.pickup_directions) else '{}'::jsonb end,
    'delivery', jsonb_build_object('region', s.delivery_region, 'city', s.delivery_city)
      || case when released then jsonb_build_object('lat', s.delivery_lat, 'lng', s.delivery_lng, 'maps_url', s.delivery_maps_url, 'directions', s.delivery_directions) else '{}'::jsonb end,
    'receipts', case when released then coalesce((
        select jsonb_agg(jsonb_build_object('id', f.id, 'mime_type', f.mime_type) order by f.created_at)
          from public.shipment_files f where f.shipment_id = s.id and f.kind = 'goods_receipt' and f.status = 'ready'), '[]'::jsonb)
      else '[]'::jsonb end,
    'support', coalesce(app.setting('support.contact'), '{}'::jsonb)
  );
end;
$$;
revoke execute on function public.driver_assignment_details(uuid) from public, anon;
grant execute on function public.driver_assignment_details(uuid) to authenticated;

/**
 * Access to a goods photo or receipt, logged like documents: the customer who owns the booking,
 * staff, or (receipts only) the assigned driver after the release condition. Used by document-url.
 */
create function public.issue_shipment_file_access(p_file_id uuid, p_purpose text default null)
returns table (bucket text, storage_path text, mime_type text, ttl_seconds int)
language plpgsql security definer
set search_path = ''
as $$
declare
  f public.shipment_files;
  s public.shipments;
begin
  select * into f from public.shipment_files where id = p_file_id;
  if found then
    select * into s from public.shipments where id = f.shipment_id;
  end if;
  if not found or not (
       s.customer_id = auth.uid()
       or app.is_admin()
       or (f.kind = 'goods_receipt' and app.details_released(s.id)
           and exists (select 1 from public.assignments a where a.shipment_id = s.id and a.driver_id = auth.uid() and a.status in ('active', 'completed')))
     ) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege', hint = 'not_allowed';
  end if;
  insert into public.document_access_log (actor_id, document_id, bucket, purpose)
  values (auth.uid(), f.id, f.bucket, left(coalesce(p_purpose, 'view'), 200));
  return query select f.bucket, f.storage_path, f.mime_type,
    least(greatest(coalesce((app.setting('storage.signed_url_ttl_s'))::int, 120), 10), 600);
end;
$$;
revoke execute on function public.issue_shipment_file_access(uuid, text) from public, anon;
grant execute on function public.issue_shipment_file_access(uuid, text) to authenticated;

------------------------------------------------------------------------------
-- Driver actions (transitions 11, 12, 13)
------------------------------------------------------------------------------
/** Transition 11: advance_paid → collected. Needs a verified payment and a recorded advance (AT4). */
create function public.driver_confirm_collection(p_assignment_id uuid) returns public.booking_status
language plpgsql security definer
set search_path = ''
as $$
declare
  a public.assignments := app.my_assignment(p_assignment_id);
begin
  if a.id is null or a.status <> 'active' then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.payments p where p.shipment_id = a.shipment_id and p.status = 'verified')
     or not exists (select 1 from public.payouts p where p.assignment_id = a.id and p.kind = 'advance') then
    raise exception 'payment must be verified and the advance recorded first' using errcode = 'check_violation', hint = 'not_paid';
  end if;
  perform app.transition_shipment(a.shipment_id, 'collected', 'driver confirmed collection');
  insert into public.journey_events (assignment_id, shipment_id, type, actor_id) values (a.id, a.shipment_id, 'collected', auth.uid());
  return 'collected';
end;
$$;

/** Transition 12: collected → in_transit. The app starts sharing location. */
create function public.driver_start_journey(p_assignment_id uuid) returns public.booking_status
language plpgsql security definer
set search_path = ''
as $$
declare
  a public.assignments := app.my_assignment(p_assignment_id);
begin
  if a.id is null or a.status <> 'active' then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  perform app.transition_shipment(a.shipment_id, 'in_transit', 'journey started');
  insert into public.journey_events (assignment_id, shipment_id, type, actor_id) values (a.id, a.shipment_id, 'journey_started', auth.uid());
  return 'in_transit';
end;
$$;

/** Transition 13: in_transit → delivery_review. At least one photo and the recipient's name (D-40). */
create function public.driver_submit_delivery(p_assignment_id uuid, p_recipient_name text, p_note text default null)
returns public.booking_status
language plpgsql security definer
set search_path = ''
as $$
declare
  a public.assignments := app.my_assignment(p_assignment_id);
  recipient text := nullif(trim(coalesce(p_recipient_name, '')), '');
begin
  if a.id is null or a.status <> 'active' then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if recipient is null or char_length(recipient) < 2 or char_length(recipient) > 100 then
    raise exception 'recipient name required' using errcode = 'check_violation', hint = 'recipient_required';
  end if;
  if not exists (select 1 from public.delivery_evidence e where e.assignment_id = a.id and e.status = 'ready') then
    raise exception 'a delivery photo is required' using errcode = 'check_violation', hint = 'photo_required';
  end if;
  update public.shipments set delivery_recipient = recipient where id = a.shipment_id;
  perform app.transition_shipment(a.shipment_id, 'delivery_review', 'delivery submitted');
  insert into public.journey_events (assignment_id, shipment_id, type, note, actor_id)
  values (a.id, a.shipment_id, 'delivery_submitted', nullif(trim(p_note), ''), auth.uid());
  return 'delivery_review';
end;
$$;

revoke execute on function public.driver_confirm_collection(uuid), public.driver_start_journey(uuid),
  public.driver_submit_delivery(uuid, text, text) from public, anon;
grant execute on function public.driver_confirm_collection(uuid), public.driver_start_journey(uuid),
  public.driver_submit_delivery(uuid, text, text) to authenticated;

------------------------------------------------------------------------------
-- Staff: confirm or reject the delivery (transitions 14 and 15, D-40: confirmed by an operator)
------------------------------------------------------------------------------
create function public.confirm_delivery(p_shipment_id uuid, p_decision text, p_reason text default null)
returns public.booking_status
language plpgsql security definer
set search_path = ''
as $$
declare
  a public.assignments;
  j public.job_posts;
  reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if not app.has_perm('review_shipments') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select * into a from public.assignments where shipment_id = p_shipment_id and status = 'active';
  select * into j from public.job_posts where id = a.job_post_id;
  if p_decision = 'confirm' then
    perform app.transition_shipment(p_shipment_id, 'delivered', 'delivery confirmed');
    insert into public.journey_events (assignment_id, shipment_id, type, actor_id) values (a.id, p_shipment_id, 'delivery_confirmed', auth.uid());
    perform app.notify(a.driver_id, 'delivery.confirmed', 'notify.deliveryConfirmed', jsonb_build_object('job_code', j.job_code));
    return 'delivered';
  elsif p_decision = 'reject' then
    if reason is null then
      raise exception 'a reason is required' using errcode = 'check_violation', hint = 'reason_required';
    end if;
    perform app.transition_shipment(p_shipment_id, 'in_transit', reason);
    insert into public.journey_events (assignment_id, shipment_id, type, note, actor_id) values (a.id, p_shipment_id, 'delivery_rejected', reason, auth.uid());
    perform app.notify(a.driver_id, 'delivery.rejected', 'notify.deliveryRejected', jsonb_build_object('job_code', j.job_code));
    return 'in_transit';
  end if;
  raise exception 'decision must be confirm or reject' using errcode = 'check_violation', hint = 'invalid_decision';
end;
$$;
revoke execute on function public.confirm_delivery(uuid, text, text) from public, anon;
grant execute on function public.confirm_delivery(uuid, text, text) to authenticated;

------------------------------------------------------------------------------
-- Staff: settle the driver's balance (transition 16: delivered → settled). Idempotent; one balance
-- per assignment, ever; refused before delivery is confirmed.
------------------------------------------------------------------------------
create function public.admin_record_settlement(
  p_shipment_id uuid, p_method text, p_external_reference text, p_paid_at timestamptz, p_idempotency_key text
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  s public.shipments;
  f public.booking_finance;
  a public.assignments;
  existing public.payouts;
  payout_id uuid;
  j public.job_posts;
begin
  if not app.has_perm('record_payouts') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if nullif(trim(coalesce(p_idempotency_key, '')), '') is null then
    raise exception 'idempotency key required' using errcode = 'check_violation', hint = 'key_required';
  end if;
  select * into existing from public.payouts where idempotency_key = p_idempotency_key;
  if found then
    return existing.id;
  end if;
  select * into s from public.shipments where id = p_shipment_id for update;
  if not found then
    raise exception 'shipment not found' using errcode = 'no_data_found';
  end if;
  select * into a from public.assignments where shipment_id = s.id and status = 'active';
  if found and exists (select 1 from public.payouts x where x.assignment_id = a.id and x.kind = 'balance') then
    raise exception 'the balance was already settled' using errcode = 'check_violation', hint = 'already_recorded';
  end if;
  -- No settlement before delivery is confirmed.
  if s.status <> 'delivered' then
    raise exception 'settlement only after delivery is confirmed' using errcode = 'check_violation', hint = 'invalid_transition';
  end if;
  select * into f from public.booking_finance where shipment_id = s.id;
  if p_method is null or p_method not in ('bank_transfer', 'mobile_money', 'cash', 'none')
     or (f.driver_balance_santim > 0 and p_method = 'none') or (f.driver_balance_santim = 0 and p_method <> 'none') then
    raise exception 'choose how the balance was paid' using errcode = 'check_violation', hint = 'invalid_method';
  end if;
  if p_paid_at is null or p_paid_at > now() + interval '5 minutes' then
    raise exception 'payment time cannot be in the future' using errcode = 'check_violation', hint = 'date_future';
  end if;

  insert into public.payouts (shipment_id, assignment_id, driver_id, kind, amount_santim, method, external_reference, paid_at, recorded_by, idempotency_key)
  values (s.id, a.id, a.driver_id, 'balance', f.driver_balance_santim, p_method, nullif(trim(p_external_reference), ''), p_paid_at, auth.uid(), p_idempotency_key)
  returning id into payout_id;
  perform app.transition_shipment(s.id, 'settled', 'balance settled');
  update public.assignments set status = 'completed' where id = a.id;
  select * into j from public.job_posts where id = a.job_post_id;
  perform app.notify(a.driver_id, 'payout.balance', 'notify.balancePaid', jsonb_build_object('job_code', j.job_code));
  perform app.audit('payout.balance', 'payouts', payout_id::text, null, jsonb_build_object('amount', f.driver_balance_santim, 'method', p_method));
  return payout_id;
end;
$$;
revoke execute on function public.admin_record_settlement(uuid, text, text, timestamptz, text) from public, anon;
grant execute on function public.admin_record_settlement(uuid, text, text, timestamptz, text) to authenticated;

select app.publish_realtime('journey_events', 'location_updates', 'delivery_evidence');
