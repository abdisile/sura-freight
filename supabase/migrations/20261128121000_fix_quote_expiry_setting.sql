-- Fix: admin_send_quote failed while quotes.expiry_hours is JSON null (D-34 open), because a JSON
-- null cannot be cast to an integer. Read the setting as text instead.
create or replace function public.admin_send_quote(p_shipment_id uuid, p_fee_santim bigint, p_advance_santim bigint)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  s public.shipments;
  a public.assignments;
  quote_id uuid;
  -- The setting is JSON null while D-34 is open: read it as text so null means "no expiry".
  expiry_hours int := (app.setting('quotes.expiry_hours') #>> '{}')::int;
begin
  if not app.has_perm('manage_jobs') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.shipments where id = p_shipment_id for update;
  if not found then
    raise exception 'shipment not found' using errcode = 'no_data_found';
  end if;
  if s.status not in ('driver_selected', 'quoted') then
    raise exception 'a quote can only be sent after a driver is selected' using errcode = 'check_violation', hint = 'invalid_transition';
  end if;
  select * into a from public.assignments where shipment_id = s.id and status = 'active';
  if not found then
    raise exception 'no driver assigned' using errcode = 'check_violation', hint = 'no_assignment';
  end if;
  if p_fee_santim is null or p_fee_santim < 0 then
    raise exception 'fee must be zero or more' using errcode = 'check_violation', hint = 'invalid_fee';
  end if;
  if p_advance_santim is null or p_advance_santim < 0 or p_advance_santim > a.agreed_driver_price_santim then
    raise exception 'advance must be between zero and the driver price' using errcode = 'check_violation', hint = 'invalid_advance';
  end if;
  perform app.check_whole_birr(p_fee_santim);
  perform app.check_whole_birr(p_advance_santim);

  insert into public.booking_finance (shipment_id, assignment_id, driver_price_santim, business_fee_santim, advance_santim, set_by)
  values (s.id, a.id, a.agreed_driver_price_santim, p_fee_santim, p_advance_santim, auth.uid())
  on conflict (shipment_id) do update
    set assignment_id = excluded.assignment_id, driver_price_santim = excluded.driver_price_santim,
        business_fee_santim = excluded.business_fee_santim, advance_santim = excluded.advance_santim,
        set_by = excluded.set_by, set_at = now();

  update public.quotes set status = 'superseded', responded_at = now() where shipment_id = s.id and status = 'sent';
  insert into public.quotes (shipment_id, total_santim, expires_at, sent_by)
  values (s.id, a.agreed_driver_price_santim + p_fee_santim,
          case when expiry_hours is null then null else now() + make_interval(hours => expiry_hours) end, auth.uid())
  returning id into quote_id;

  if s.status = 'driver_selected' then
    perform app.transition_shipment(s.id, 'quoted', 'quote sent');
  else
    perform app.notify(s.customer_id, 'shipment.quote', 'notify.quoteUpdated', jsonb_build_object('reference', s.reference));
  end if;
  perform app.audit('quote.send', 'shipments', s.id::text, null,
                    jsonb_build_object('quote_id', quote_id, 'fee', p_fee_santim, 'advance', p_advance_santim,
                                       'driver_price', a.agreed_driver_price_santim));
  return quote_id;
end;
$$;
