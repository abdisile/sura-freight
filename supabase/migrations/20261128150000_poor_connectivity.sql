-- M7.6 Poor connectivity: sending a shipment request twice must not create two bookings.
-- On a weak connection the answer can be lost after the booking was created; the app then retries
-- (or the customer presses Send again) with the same client key, and gets the same booking back.
alter table public.shipments add column client_key uuid;
create unique index shipments_customer_client_key on public.shipments (customer_id, client_key) where client_key is not null;
comment on column public.shipments.client_key is 'Random key chosen by the app per request form, so a repeated send returns the same booking (M7.6).';

create or replace function public.customer_submit_shipment(p jsonb)
returns table (id uuid, reference text)
language plpgsql security definer
set search_path = ''
as $$
declare
  s public.shipments;
  coords numeric[];
  -- #>> '{}' so a setting stored as JSON null falls back to the default instead of failing.
  lead_hours int := coalesce((app.setting('shipments.min_lead_hours') #>> '{}')::int, 24);
  key uuid := nullif(p ->> 'client_key', '')::uuid;
  earliest date := ((now() + make_interval(hours => lead_hours)) at time zone 'Africa/Addis_Ababa')::date;
begin
  if app.role() is distinct from 'customer' then
    raise exception 'only customers can request shipments' using errcode = 'insufficient_privilege';
  end if;
  -- The same request sent again (the answer was lost and the app retried, or Send was pressed
  -- twice): return the booking already created and change nothing. Checked before the date rule,
  -- so a retry the next day still finds it.
  if key is not null then
    return query select x.id, x.reference from public.shipments x where x.customer_id = auth.uid() and x.client_key = key;
    if found then
      return;
    end if;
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
  s.client_key := key;
  begin
    insert into public.shipments select s.*;
  exception when unique_violation then
    -- Two copies of the same request arrived at the same moment: the other one won.
    return query select x.id, x.reference from public.shipments x where x.customer_id = auth.uid() and x.client_key = key;
    return;
  end;

  insert into public.shipment_status_history (shipment_id, from_status, to_status, actor_id, actor_role)
  values (s.id, null, 'submitted', auth.uid(), 'customer');
  perform app.audit('shipment.submit', 'shipments', s.id::text, null,
                    jsonb_build_object('reference', s.reference, 'coords_missing', s.coords_missing));
  return query select s.id, s.reference;
end;
$$;
revoke execute on function public.customer_submit_shipment(jsonb) from public, anon;
grant execute on function public.customer_submit_shipment(jsonb) to authenticated;
