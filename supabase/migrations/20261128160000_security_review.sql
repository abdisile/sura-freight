-- M8.1 security review: fixes for the findings (docs/SECURITY_REVIEW.md).

-- S-01: trigger functions kept the default EXECUTE grant for PUBLIC. Postgres never lets a client
-- call a trigger function directly, but CLAUDE.md requires every security definer function to
-- revoke EXECUTE from public and anon, and the guard test now checks triggers too.
revoke execute on function app.check_driver_regions() from public, anon, authenticated;
revoke execute on function app.check_vehicle_limit() from public, anon, authenticated;
revoke execute on function app.create_driver_profile() from public, anon, authenticated;
revoke execute on function app.handle_new_user() from public, anon, authenticated;
revoke execute on function app.note_latest_location() from public, anon, authenticated;
revoke execute on function app.touch_assignment_for_finance() from public, anon, authenticated;
revoke execute on function app.touch_assignment_for_status() from public, anon, authenticated;

-- Helper for S-16/S-17: a folder name (text) as a uuid, or null when it is not one. Never throws,
-- so storage policies can compare it with an indexed uuid column instead of casting every row.
create or replace function app.try_uuid(p text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when p ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p::uuid end
$$;
revoke execute on function app.try_uuid(text) from public, anon, authenticated;

-- S-14: a pending admin needs a one-time code as well as the email (see app.handle_new_user below).
alter table public.pending_admins add column claim text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
comment on column public.pending_admins.claim is
  'One-time code that scripts/create-admin.mjs also puts in the new user''s metadata (admin_claim). Without it a sign-up with the same email stays a normal account.';

-- S-03: the staff note on a booking moves to a staff-only table. On public.shipments every column
-- is readable by the booking's customer (and sent to them live), so the note was not private.
create table public.shipment_staff_notes (
  shipment_id uuid primary key references public.shipments (id) on delete cascade,
  note        text not null check (char_length(note) between 1 and 2000),
  updated_by  uuid references public.profiles (id),
  updated_at  timestamptz not null default now()
);
comment on table public.shipment_staff_notes is 'Internal staff notes per booking (M8.1). Staff only; never shown to customers or drivers.';
alter table public.shipment_staff_notes enable row level security;
revoke all on public.shipment_staff_notes from anon, authenticated;
grant select on public.shipment_staff_notes to authenticated;
create policy shipment_staff_notes_select on public.shipment_staff_notes for select to authenticated
  using ((select app.is_admin()));
insert into public.shipment_staff_notes (shipment_id, note, updated_at)
  select id, admin_note, updated_at from public.shipments where nullif(trim(admin_note), '') is not null;
alter table public.shipments drop column admin_note;
select app.publish_realtime('shipment_staff_notes');

create or replace function public.admin_set_shipment_note(p_shipment_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cleaned text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not app.has_perm('review_shipments') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then
    raise exception 'note too long' using errcode = 'check_violation', hint = 'too_long';
  end if;
  if not exists (select 1 from public.shipments where id = p_shipment_id) then
    raise exception 'shipment not found' using errcode = 'no_data_found';
  end if;
  if cleaned is null then
    delete from public.shipment_staff_notes where shipment_id = p_shipment_id;
  else
    insert into public.shipment_staff_notes (shipment_id, note, updated_by, updated_at)
    values (p_shipment_id, cleaned, auth.uid(), now())
    on conflict (shipment_id) do update set note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
  perform app.audit('shipment.note', 'shipments', p_shipment_id::text, null, '{}'::jsonb);
end;
$$;
revoke execute on function public.admin_set_shipment_note(uuid, text) from public, anon;
grant execute on function public.admin_set_shipment_note(uuid, text) to authenticated;

-- S-16: payment proofs per booking get a limit like goods photos and receipts.
insert into public.app_settings (key, value, is_public, decision_ref, description) values
  ('uploads.max_payment_proofs', '5', true, 'D-12', 'Maximum payment proof files per booking')
on conflict (key) do nothing;

-- S-18: the phone sign-in helpers check the caller themselves too (not only through EXECUTE grants).
create or replace function public.phone_sign_in_record(p_phone text, p_ip text, p_succeeded boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  insert into public.phone_sign_in_attempts (phone, ip, succeeded) values (p_phone, p_ip, p_succeeded);
end;
$$;

-- Generated from the live definitions with targeted changes only (each marked S-xx).
-- S-02: two-step sign-in (MFA) is required unless admin.require_mfa is exactly JSON false (fails closed).
CREATE OR REPLACE FUNCTION app.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(
    (select p.role = 'admin' from public.profiles p where p.id = auth.uid())
    and (
      coalesce((select s.value = 'false'::jsonb from public.app_settings s where s.key = 'admin.require_mfa'), false)
      or coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    ),
    false
  )
$function$;

-- S-02, S-04: settings are validated before they are saved.
CREATE OR REPLACE FUNCTION public.admin_update_setting(p_key text, p_value jsonb, p_reason text)
 RETURNS app_settings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- S-02: a setting keeps its JSON type (a boolean stays a boolean, a number a number), so "true"
  -- as text can never switch a safety check off, and code that reads a number never gets null.
  -- Only a setting that starts out empty (JSON null) may take any type.
  if p_value is null or (jsonb_typeof(old_value) <> 'null' and jsonb_typeof(p_value) <> jsonb_typeof(old_value)) then
    raise exception 'setting % must stay a %', p_key, jsonb_typeof(old_value) using errcode = 'check_violation', hint = 'invalid_value';
  end if;
  -- S-04: exact addresses are never released before the payment is verified (CLAUDE.md, D-39).
  if p_key = 'release.driver_details_after' then
    if not ((p_value #>> '{}') = any (enum_range(null::public.booking_status)::text[])) then
      raise exception 'unknown booking status' using errcode = 'check_violation', hint = 'invalid_value';
    end if;
    if (p_value #>> '{}')::public.booking_status < 'paid' then
      raise exception 'details can only be released at "paid" or later' using errcode = 'check_violation', hint = 'invalid_value';
    end if;
  end if;

  update public.app_settings
     set value = p_value, updated_by = auth.uid()
   where key = p_key
  returning * into result;

  perform app.audit('setting.update', 'app_settings', p_key, p_reason,
                    jsonb_build_object('old', old_value, 'new', p_value));
  return result;
end;
$function$;

-- S-04: never earlier than "paid", whatever the setting says.
CREATE OR REPLACE FUNCTION app.details_released(p_shipment_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.shipments s
     where s.id = p_shipment_id
       and s.status >= greatest(coalesce(app.setting('release.driver_details_after') #>> '{}', 'paid')::public.booking_status, 'paid'::public.booking_status)
  )
$function$;

-- S-05: the decision must be exactly verify or reject.
CREATE OR REPLACE FUNCTION public.admin_verify_payment(p_payment_id uuid, p_decision text, p_amount_received_santim bigint, p_reason text, p_note text, p_idempotency_key text)
 RETURNS payment_status
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pay public.payments;
  q public.quotes;
  reason text := nullif(trim(coalesce(p_reason, '')), '');
  new_flags text[];
begin
  if not app.has_perm('verify_payments') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if nullif(trim(coalesce(p_idempotency_key, '')), '') is null then
    raise exception 'idempotency key required' using errcode = 'check_violation', hint = 'key_required';
  end if;
  select * into pay from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'payment not found' using errcode = 'no_data_found';
  end if;
  -- The same request again: return what it did the first time, change nothing.
  if pay.decision_key = p_idempotency_key then
    return pay.status;
  end if;
  if pay.status <> 'submitted' then
    raise exception 'this payment was already decided' using errcode = 'check_violation', hint = 'already_decided';
  end if;
  select * into q from public.quotes where id = pay.quote_id;

  -- S-05: a missing (null) decision used to fall through to "verify".
  if p_decision is null or p_decision not in ('verify', 'reject') then
    raise exception 'decision must be verify or reject' using errcode = 'check_violation', hint = 'invalid_decision';
  end if;
  if p_decision = 'reject' then
    if reason is null then
      raise exception 'a reason for the customer is required' using errcode = 'check_violation', hint = 'reason_required';
    end if;
    update public.payments
       set status = 'rejected', rejection_reason = reason, verification_note = nullif(trim(p_note), ''),
           amount_received_santim = p_amount_received_santim, verified_by = auth.uid(), verified_at = now(),
           decision_key = p_idempotency_key
     where id = pay.id;
    perform app.transition_shipment(pay.shipment_id, 'awaiting_payment', 'payment rejected');
    perform app.audit('payment.reject', 'payments', pay.id::text, reason, '{}'::jsonb);
    return 'rejected';
  elsif p_decision <> 'verify' then
    raise exception 'decision must be verify or reject' using errcode = 'check_violation', hint = 'invalid_decision';
  end if;

  if p_amount_received_santim is null or p_amount_received_santim < 0 then
    raise exception 'enter the amount actually received' using errcode = 'check_violation', hint = 'amount_required';
  end if;
  new_flags := pay.flags;
  if p_amount_received_santim < q.total_santim then
    -- Underpaid: record and flag, keep in review for staff to follow up (D-33).
    update public.payments
       set flags = array(select distinct unnest(new_flags || '{underpaid}'::text[])), amount_received_santim = p_amount_received_santim,
           verification_note = nullif(trim(p_note), '')
     where id = pay.id;
    perform app.audit('payment.underpaid', 'payments', pay.id::text, p_note,
                      jsonb_build_object('received', p_amount_received_santim, 'total', q.total_santim));
    -- Still "submitted": the booking stays in payment review. (Raising here would undo the flag.)
    return 'submitted';
  end if;
  if p_amount_received_santim > q.total_santim then
    new_flags := array(select distinct unnest(new_flags || '{overpaid}'::text[]));
  end if;

  update public.payments
     set status = 'verified', flags = new_flags, amount_received_santim = p_amount_received_santim,
         verification_note = nullif(trim(p_note), ''), verified_by = auth.uid(), verified_at = now(),
         decision_key = p_idempotency_key
   where id = pay.id;
  perform app.transition_shipment(pay.shipment_id, 'paid', 'payment verified');
  perform app.audit('payment.verify', 'payments', pay.id::text, p_note,
                    jsonb_build_object('received', p_amount_received_santim, 'total', q.total_santim, 'flags', new_flags));
  return 'verified';
end;
$function$;

-- S-06, S-07, S-08: payment submission.
CREATE OR REPLACE FUNCTION public.customer_submit_payment(p_shipment_id uuid, p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.shipments;
  q public.quotes;
  existing uuid;
  proof public.payment_proofs;
  payment_id uuid;
  txn text := trim(coalesce(p ->> 'transaction_ref', ''));
  key text := nullif(trim(coalesce(p ->> 'idempotency_key', '')), '');
  account uuid := nullif(p ->> 'payment_account_id', '')::uuid;
  flags text[] := '{}';
begin
  if key is null or char_length(key) > 100 then
    raise exception 'idempotency key required' using errcode = 'check_violation', hint = 'key_required';
  end if;
  select * into s from public.shipments where id = p_shipment_id for update;
  if not found or s.customer_id is distinct from auth.uid() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  -- The same submission again: return the first result (S-08: only after the owner check).
  select id into existing from public.payments where submit_key = key and shipment_id = p_shipment_id;
  if found then
    return existing;
  end if;
  if s.status <> 'awaiting_payment' then
    raise exception 'this booking is not waiting for payment' using errcode = 'check_violation', hint = 'invalid_transition';
  end if;
  select * into q from public.quotes where shipment_id = s.id and status = 'accepted';
  if not found then
    raise exception 'no accepted quote' using errcode = 'check_violation', hint = 'no_quote';
  end if;
  select * into proof from public.payment_proofs where id = nullif(p ->> 'proof_id', '')::uuid and shipment_id = s.id;
  -- S-07: a proof the scanner rejected cannot carry a payment.
  if not found or proof.status = 'rejected' or exists (select 1 from public.payments x where x.proof_id = proof.id) then
    raise exception 'a payment proof is required' using errcode = 'check_violation', hint = 'proof_required';
  end if;
  if char_length(txn) < 3 or char_length(txn) > 100 then
    raise exception 'transaction reference required' using errcode = 'check_violation', hint = 'txn_required';
  end if;
  if (p ->> 'paid_on')::date > (now() at time zone 'Africa/Addis_Ababa')::date then
    raise exception 'payment date is in the future' using errcode = 'check_violation', hint = 'date_future';
  end if;
  if account is not null and not exists (select 1 from public.payment_accounts pa where pa.id = account and pa.active and pa.method::text = p ->> 'method') then
    raise exception 'unknown account' using errcode = 'check_violation', hint = 'invalid_account';
  end if;
  -- S-06: one submission per transaction reference at a time, so two payments sent at the same
  -- moment with the same reference cannot miss each other; both are flagged.
  perform pg_advisory_xact_lock(hashtext('payment-txn:' || app.normalise_txn_ref(txn)));
  if exists (select 1 from public.payments x where app.normalise_txn_ref(x.transaction_ref) = app.normalise_txn_ref(txn)) then
    flags := array_append(flags, 'duplicate_txn_ref');
    update public.payments x
       set flags = array(select distinct unnest(x.flags || '{duplicate_txn_ref}'::text[]))
     where app.normalise_txn_ref(x.transaction_ref) = app.normalise_txn_ref(txn)
       and not ('duplicate_txn_ref' = any (x.flags));
  end if;

  insert into public.payments (shipment_id, quote_id, reference, method, payment_account_id, transaction_ref,
                               amount_claimed_santim, paid_on, proof_id, flags, submit_key)
  values (s.id, q.id, s.reference, (p ->> 'method')::public.payment_method, account, txn,
          (p ->> 'amount_santim')::bigint, (p ->> 'paid_on')::date, proof.id, flags, key)
  returning id into payment_id;

  perform app.transition_shipment(s.id, 'payment_review', 'payment submitted');
  perform app.audit('payment.submit', 'payments', payment_id::text, null,
                    jsonb_build_object('reference', s.reference, 'amount', (p ->> 'amount_santim')::bigint, 'flags', flags));
  return payment_id;
end;
$function$;

-- S-09: public.admin_record_advance
CREATE OR REPLACE FUNCTION public.admin_record_advance(p_shipment_id uuid, p_method text, p_external_reference text, p_paid_at timestamp with time zone, p_idempotency_key text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- S-09: a key belongs to one payout; reusing it for another booking or kind is an error.
  select * into existing from public.payouts where idempotency_key = p_idempotency_key;
  if found then
    if existing.shipment_id <> p_shipment_id or existing.kind <> 'advance' then
      raise exception 'this request key was already used for another payout' using errcode = 'check_violation', hint = 'key_reused';
    end if;
    return existing.id;
  end if;

  select * into s from public.shipments where id = p_shipment_id for update;
  if not found then
    raise exception 'shipment not found' using errcode = 'no_data_found';
  end if;
  -- S-09: look again once the booking is locked, so a repeat sent at the same moment gets the same answer.
  select * into existing from public.payouts where idempotency_key = p_idempotency_key;
  if found then
    if existing.shipment_id <> p_shipment_id or existing.kind <> 'advance' then
      raise exception 'this request key was already used for another payout' using errcode = 'check_violation', hint = 'key_reused';
    end if;
    return existing.id;
  end if;
  select * into a from public.assignments where shipment_id = s.id and status = 'active';
  if found and exists (select 1 from public.payouts x where x.assignment_id = a.id and x.kind = 'advance') then
    raise exception 'the advance was already recorded' using errcode = 'check_violation', hint = 'already_recorded';
  end if;
  -- No collection before payment is verified: the advance needs status "paid".
  if s.status <> 'paid' then
    raise exception 'the advance can only be recorded after payment is verified' using errcode = 'check_violation', hint = 'invalid_transition';
  end if;
  select * into f from public.booking_finance where shipment_id = s.id;
  if p_method is null or p_method not in ('bank_transfer', 'mobile_money', 'cash', 'none')
     or (f.advance_santim > 0 and p_method = 'none') or (f.advance_santim = 0 and p_method <> 'none') then
    raise exception 'choose how the advance was paid' using errcode = 'check_violation', hint = 'invalid_method';
  end if;
  if p_paid_at is null or p_paid_at > now() + interval '5 minutes' then
    raise exception 'payment time cannot be in the future' using errcode = 'check_violation', hint = 'date_future';
  end if;

  insert into public.payouts (shipment_id, assignment_id, driver_id, kind, amount_santim, method, external_reference,
                              paid_at, recorded_by, idempotency_key)
  values (s.id, a.id, a.driver_id, 'advance', f.advance_santim, p_method, nullif(trim(p_external_reference), ''),
          p_paid_at, auth.uid(), p_idempotency_key)
  returning id into payout_id;

  perform app.transition_shipment(s.id, 'advance_paid', 'advance recorded');
  select * into j from public.job_posts where id = a.job_post_id;
  perform app.notify(a.driver_id, 'payout.advance', 'notify.advancePaid', jsonb_build_object('job_code', j.job_code));
  perform app.audit('payout.advance', 'payouts', payout_id::text, null,
                    jsonb_build_object('amount', f.advance_santim, 'method', p_method));
  return payout_id;
end;
$function$;

-- S-09: public.admin_record_settlement
CREATE OR REPLACE FUNCTION public.admin_record_settlement(p_shipment_id uuid, p_method text, p_external_reference text, p_paid_at timestamp with time zone, p_idempotency_key text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- S-09: a key belongs to one payout; reusing it for another booking or kind is an error.
  select * into existing from public.payouts where idempotency_key = p_idempotency_key;
  if found then
    if existing.shipment_id <> p_shipment_id or existing.kind <> 'balance' then
      raise exception 'this request key was already used for another payout' using errcode = 'check_violation', hint = 'key_reused';
    end if;
    return existing.id;
  end if;
  select * into s from public.shipments where id = p_shipment_id for update;
  if not found then
    raise exception 'shipment not found' using errcode = 'no_data_found';
  end if;
  -- S-09: look again once the booking is locked, so a repeat sent at the same moment gets the same answer.
  select * into existing from public.payouts where idempotency_key = p_idempotency_key;
  if found then
    if existing.shipment_id <> p_shipment_id or existing.kind <> 'balance' then
      raise exception 'this request key was already used for another payout' using errcode = 'check_violation', hint = 'key_reused';
    end if;
    return existing.id;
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
$function$;

-- S-10: the expiry update was always rolled back by the error after it; the date check alone decides.
CREATE OR REPLACE FUNCTION public.customer_accept_quote(p_quote_id uuid)
 RETURNS booking_status
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q public.quotes;
begin
  select * into q from public.quotes where id = p_quote_id for update;
  if not found or not exists (select 1 from public.shipments s where s.id = q.shipment_id and s.customer_id = auth.uid()) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if q.status <> 'sent' then
    raise exception 'this quote is no longer open' using errcode = 'check_violation', hint = 'quote_not_open';
  end if;
  if q.expires_at is not null and q.expires_at <= now() then
    raise exception 'this quote has expired' using errcode = 'check_violation', hint = 'quote_expired';
  end if;
  update public.quotes set status = 'accepted', responded_at = now() where id = q.id;
  return (app.transition_shipment(q.shipment_id, 'awaiting_payment', 'quote accepted')).status;
end;
$function$;

-- S-11: an approved driver always needs approved required documents; driver_docs.block_bidding_on_expiry
-- = false waives only the expiry dates, not the documents themselves.
CREATE OR REPLACE FUNCTION app.driver_is_approved(p_driver_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
      select 1 from public.driver_profiles d
      join public.profiles p on p.id = d.user_id
     where d.user_id = p_driver_id and p.role = 'driver' and d.approval_status = 'approved'
  )
  and (
    coalesce((app.setting('driver_docs.block_bidding_on_expiry') #>> '{}')::boolean, true) = false
    or coalesce((select d.licence_expiry > current_date from public.driver_profiles d where d.user_id = p_driver_id), false)
  )
  and not exists (
    select 1 from unnest(app.required_driver_documents()) as t(doc_type)
     where not exists (
       select 1 from public.driver_documents dd
        where dd.driver_id = p_driver_id and dd.doc_type = t.doc_type and dd.status = 'approved'
          and (dd.expiry_date is null or dd.expiry_date > current_date
               or coalesce((app.setting('driver_docs.block_bidding_on_expiry') #>> '{}')::boolean, true) = false)
     )
  )
$function$;

-- S-12: goods photos and receipts.
CREATE OR REPLACE FUNCTION public.issue_shipment_file_access(p_file_id uuid, p_purpose text DEFAULT NULL::text)
 RETURNS TABLE(bucket text, storage_path text, mime_type text, ttl_seconds integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  -- S-12: only the customer may open their own file before the scanner clears it, or after it was rejected.
  if s.customer_id is distinct from auth.uid() and f.status <> 'ready' then
    raise exception 'file not available' using errcode = 'check_violation',
      hint = case when f.status = 'pending_scan' then 'pending_scan' else 'not_allowed' end;
  end if;
  insert into public.document_access_log (actor_id, document_id, bucket, purpose)
  values (auth.uid(), f.id, f.bucket, left(coalesce(p_purpose, 'view'), 200));
  return query select f.bucket, f.storage_path, f.mime_type,
    least(greatest(coalesce((app.setting('storage.signed_url_ttl_s'))::int, 120), 10), 600);
end;
$function$;

-- S-13: state machine helper.
CREATE OR REPLACE FUNCTION app.transition_shipment(p_shipment_id uuid, p_to booking_status, p_reason text DEFAULT NULL::text)
 RETURNS shipments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.shipments;
  v_from public.booking_status;
  v_actor public.app_role := app.role();
begin
  select * into s from public.shipments where id = p_shipment_id for update;
  if not found then
    raise exception 'shipment not found' using errcode = 'no_data_found';
  end if;
  v_from := s.status;

  -- S-13: who first, then what. Callers check this too; this is the second line of defence.
  if v_actor = 'customer' and s.customer_id is distinct from auth.uid() then
    raise exception 'not your booking' using errcode = 'insufficient_privilege';
  end if;
  if v_actor = 'driver' and not exists (
    select 1 from public.assignments a where a.shipment_id = s.id and a.driver_id = auth.uid() and a.status = 'active'
  ) then
    raise exception 'not your job' using errcode = 'insufficient_privilege';
  end if;
  if not exists (
    select 1 from public.allowed_transitions t
     where t.from_status = v_from and t.to_status = p_to and t.actor = v_actor
       and (v_actor <> 'admin' or app.is_admin())
       and (t.permission is null or app.has_perm(t.permission))
  ) then
    -- S-13: no booking reference in the message (a driver must not learn the customer's reference).
    raise exception 'cannot move this booking from % to % as %', v_from, p_to, coalesce(v_actor::text, 'nobody')
      using errcode = 'check_violation', hint = 'invalid_transition';
  end if;

  update public.shipments set status = p_to, updated_at = now() where id = s.id returning * into s;
  insert into public.shipment_status_history (shipment_id, from_status, to_status, actor_id, actor_role, reason)
  values (s.id, v_from, p_to, auth.uid(), v_actor, p_reason);
  perform app.audit('shipment.transition', 'shipments', s.id::text, p_reason,
                    jsonb_build_object('reference', s.reference, 'from', v_from, 'to', p_to));
  perform app.notify(s.customer_id, 'shipment.status', 'notify.shipmentStatus',
                     jsonb_build_object('reference', s.reference, 'status', p_to));
  return s;
end;
$function$;

-- S-14: admin sign-up claim.
CREATE OR REPLACE FUNCTION app.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  requested text := meta ->> 'role';
  lang text := meta ->> 'preferred_language';
  is_admin boolean;
begin
  delete from public.pending_admins
   where email = lower(new.email) and created_at > now() - interval '15 minutes'
     -- S-14: the one-time code from scripts/create-admin.mjs; someone signing up with the same email cannot know it.
     and claim = meta ->> 'admin_claim';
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
$function$;

-- S-15: test-data purge.
CREATE OR REPLACE FUNCTION public.purge_test_shipments(p_customer_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  removed int;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from auth.users u where u.id = any (p_customer_ids) and coalesce(u.email, '') not like '%@example.test') then
    raise exception 'only fake test accounts can be purged' using errcode = 'insufficient_privilege';
  end if;
  perform set_config('app.purging_test_data', 'on', true);
  delete from public.shipments s where s.customer_id = any (p_customer_ids);
  get diagnostics removed = row_count;
  perform set_config('app.purging_test_data', 'off', true);
  perform app.audit('test_data.purge', 'shipments', null, 'fake test accounts only', jsonb_build_object('removed', removed));
  return removed;
end;
$function$;

-- S-16: the photo count is checked with the assignment locked.
CREATE OR REPLACE FUNCTION public.finalise_delivery_evidence(p_driver_id uuid, p_storage_path text, p_detected_mime text)
 RETURNS TABLE(id uuid, status file_status)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  select * into a from public.assignments x where x.id = app.try_uuid(split_part(p_storage_path, '/', 1)) for update;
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
$function$;

-- S-16: vehicle limit.
CREATE OR REPLACE FUNCTION app.check_vehicle_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- S-16: one vehicle insert per driver at a time, so two at once cannot pass the limit together.
  perform 1 from public.driver_profiles where user_id = new.driver_id for update;
  if (select count(*) from public.vehicles where driver_id = new.driver_id)
     >= coalesce((app.setting('vehicles.max_per_driver'))::int, 1) then
    raise exception 'vehicle limit reached' using errcode = 'check_violation';
  end if;
  return new;
end;
$function$;

-- S-16: payment proofs.
CREATE OR REPLACE FUNCTION public.finalise_payment_proof(p_customer_id uuid, p_storage_path text, p_detected_mime text)
 RETURNS TABLE(id uuid, status file_status)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  shipment public.shipments;
  obj record;
  existing record;
  new_id uuid;
  new_status public.file_status;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select * into shipment from public.shipments s where s.id = app.try_uuid(split_part(p_storage_path, '/', 1)) for update;
  if not found or shipment.customer_id <> p_customer_id then
    raise exception 'wrong folder' using errcode = 'check_violation', hint = 'wrong_folder';
  end if;
  select p.id, p.status into existing from public.payment_proofs p where p.storage_path = p_storage_path;
  if found then
    return query select existing.id, existing.status;
    return;
  end if;
  if shipment.status <> 'awaiting_payment' then
    raise exception 'booking is not awaiting payment' using errcode = 'check_violation', hint = 'not_editable';
  end if;
  -- S-16: a cap on proofs per booking (uploads.max_payment_proofs, default 5).
  if (select count(*) from public.payment_proofs p where p.shipment_id = shipment.id)
     >= coalesce((app.setting('uploads.max_payment_proofs') #>> '{}')::int, 5) then
    raise exception 'too many files' using errcode = 'check_violation', hint = 'too_many_files';
  end if;
  select o.metadata ->> 'mimetype' as mime, (o.metadata ->> 'size')::bigint as size into obj
    from storage.objects o
   where o.bucket_id = 'payment-proofs' and o.name = p_storage_path and o.owner_id = p_customer_id::text;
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
  insert into public.payment_proofs (shipment_id, storage_path, mime_type, size_bytes, status)
  values (shipment.id, p_storage_path, obj.mime, obj.size, new_status)
  returning payment_proofs.id into new_id;
  insert into public.audit_log (actor_id, actor_role, action, entity, entity_id, details)
  values (p_customer_id, 'customer', 'payment_proof.add', 'shipments', shipment.id::text, jsonb_build_object('proof_id', new_id));
  return query select new_id, new_status;
end;
$function$;

-- S-17: app.customer_owns_shipment
CREATE OR REPLACE FUNCTION app.customer_owns_shipment(p_shipment_id text, p_editable boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.shipments s
     where s.id = app.try_uuid(p_shipment_id) and s.customer_id = auth.uid()
       and (not p_editable or s.status = 'submitted')
  )
$function$;

-- S-17: app.customer_awaits_payment
CREATE OR REPLACE FUNCTION app.customer_awaits_payment(p_shipment_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.shipments s
                  where s.id = app.try_uuid(p_shipment_id) and s.customer_id = auth.uid() and s.status = 'awaiting_payment')
$function$;

-- S-17: app.driver_in_transit
CREATE OR REPLACE FUNCTION app.driver_in_transit(p_assignment_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.assignments a join public.shipments s on s.id = a.shipment_id
     where a.id = app.try_uuid(p_assignment_id) and a.driver_id = auth.uid() and a.status = 'active' and s.status = 'in_transit'
  )
$function$;

-- S-17: app.driver_owns_assignment
CREATE OR REPLACE FUNCTION app.driver_owns_assignment(p_assignment_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists (select 1 from public.assignments a where a.id = app.try_uuid(p_assignment_id) and a.driver_id = auth.uid()) $function$;

-- S-18: phone sign-in lookup.
CREATE OR REPLACE FUNCTION public.phone_sign_in_lookup(p_phone text, p_ip text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  window_start timestamptz := now() - make_interval(mins => coalesce((app.setting('auth.phone_sign_in_window_minutes'))::int, 15));
  phone_failures int;
  ip_failures int;
  result text;
begin
  -- S-18: only the phone-sign-in Edge Function (service role) may ask.
  if auth.role() is distinct from 'service_role' then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select count(*) into phone_failures from public.phone_sign_in_attempts
   where phone = p_phone and not succeeded and at > window_start;
  select count(*) into ip_failures from public.phone_sign_in_attempts
   where p_ip is not null and ip = p_ip and not succeeded and at > window_start;

  if phone_failures >= coalesce((app.setting('auth.phone_sign_in_max_failures_per_phone'))::int, 5)
     or ip_failures >= coalesce((app.setting('auth.phone_sign_in_max_failures_per_ip'))::int, 20) then
    raise exception 'too many failed attempts' using hint = 'rate_limited';
  end if;

  select u.email into result
    from public.profiles p
    join auth.users u on u.id = p.id
   where p.phone = p_phone
     and p.role in ('customer', 'driver') -- admins sign in on the website, with MFA (D-04, D-49)
     and u.deleted_at is null;
  return result;
end;
$function$;
