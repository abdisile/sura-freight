-- A second settlement must say "already settled" even after the assignment is completed.
create or replace function public.admin_record_settlement(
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
  -- Checked on the booking, not the assignment: once settled, the assignment is "completed".
  if exists (select 1 from public.payouts x where x.shipment_id = s.id and x.kind = 'balance') then
    raise exception 'the balance was already settled' using errcode = 'check_violation', hint = 'already_recorded';
  end if;
  -- No settlement before delivery is confirmed.
  if s.status <> 'delivered' then
    raise exception 'settlement only after delivery is confirmed' using errcode = 'check_violation', hint = 'invalid_transition';
  end if;
  select * into a from public.assignments where shipment_id = s.id and status = 'active';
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
