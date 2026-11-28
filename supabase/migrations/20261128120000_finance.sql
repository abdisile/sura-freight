-- M5 Finance (ARCHITECTURE.md §3.5; brief page 5; D-29 to D-37).
-- Money is integer santim (1 birr = 100 santim). Customer total = driver price + fee.
-- Driver balance = driver price − advance. Customers see the total only (D-31); drivers see only
-- their agreed price, advance and balance. Every money action is an RPC that checks the caller,
-- the booking status (state machine) and writes an audit row. Payment and payout actions are
-- idempotent: repeating a call with the same key changes nothing.

------------------------------------------------------------------------------
-- Breakdown (staff only)
------------------------------------------------------------------------------
create table public.booking_finance (
  shipment_id            uuid primary key references public.shipments (id) on delete cascade,
  assignment_id          uuid not null references public.assignments (id) on delete cascade,
  driver_price_santim    bigint not null check (driver_price_santim > 0),
  business_fee_santim    bigint not null check (business_fee_santim >= 0),
  customer_total_santim  bigint generated always as (driver_price_santim + business_fee_santim) stored,
  advance_santim         bigint not null check (advance_santim >= 0 and advance_santim <= driver_price_santim),
  driver_balance_santim  bigint generated always as (driver_price_santim - advance_santim) stored,
  tax_santim             bigint check (tax_santim >= 0), -- D-36: no logic yet
  set_by                 uuid references public.profiles (id) on delete set null,
  set_at                 timestamptz not null default now()
);
comment on table public.booking_finance is 'Driver price, fee, advance and balance. Staff only: customers see the quote total, drivers their own amounts via RPC.';

------------------------------------------------------------------------------
-- Quotes (customer sees the total only)
------------------------------------------------------------------------------
create type public.quote_status as enum ('sent', 'accepted', 'declined', 'expired', 'superseded');

create table public.quotes (
  id            uuid primary key default gen_random_uuid(),
  shipment_id   uuid not null references public.shipments (id) on delete cascade,
  total_santim  bigint not null check (total_santim > 0),
  expires_at    timestamptz,
  status        public.quote_status not null default 'sent',
  sent_by       uuid references public.profiles (id) on delete set null,
  sent_at       timestamptz not null default now(),
  responded_at  timestamptz
);
create unique index quotes_one_open_per_shipment on public.quotes (shipment_id) where status in ('sent', 'accepted');
create index quotes_shipment_idx on public.quotes (shipment_id, sent_at desc);

------------------------------------------------------------------------------
-- Where customers pay (D-29). Development uses FAKE placeholder accounts only.
------------------------------------------------------------------------------
create type public.payment_method as enum ('bank_transfer', 'mobile_money');

create table public.payment_accounts (
  id              uuid primary key default gen_random_uuid(),
  method          public.payment_method not null,
  provider        text not null check (char_length(provider) between 2 and 100),
  account_name    text not null check (char_length(account_name) between 2 and 100),
  account_number  text not null check (char_length(account_number) between 3 and 50),
  instructions    jsonb not null default '{}'::jsonb check (jsonb_typeof(instructions) = 'object'),
  active          boolean not null default true,
  sort_order      int not null default 0
);
comment on table public.payment_accounts is 'PLACEHOLDER(D-29): fake accounts until the business provides real ones. Never commit real account numbers.';
insert into public.payment_accounts (method, provider, account_name, account_number, instructions, sort_order) values
  ('bank_transfer', 'Example Bank (placeholder)', 'Freight Ethiopia (fake)', '0000-0000-0000-0000',
   '{"en":"Write your booking reference in the transfer note.","om":"Yaada dabarsaa keessatti lakkoofsa ajaja keetii barreessi.","am":"በማስተላለፊያ ማስታወሻው ላይ የትዕዛዝ ማጣቀሻ ቁጥርዎን ይጻፉ።"}', 10),
  ('mobile_money', 'Example Mobile Money (placeholder)', 'Freight Ethiopia (fake)', '000000',
   '{"en":"Pay to the merchant number and use your booking reference as the reason.","om":"Lakkoofsa daldalaatti kaffaliitii lakkoofsa ajaja keetii akka sababaatti fayyadami.","am":"ወደ ነጋዴ ቁጥሩ ይክፈሉ እና የትዕዛዝ ማጣቀሻ ቁጥርዎን እንደ ምክንያት ይጠቀሙ።"}', 20);

------------------------------------------------------------------------------
-- Payment proofs (private bucket payment-proofs, path <shipment id>/<random>.<ext>)
------------------------------------------------------------------------------
create table public.payment_proofs (
  id            uuid primary key default gen_random_uuid(),
  shipment_id   uuid not null references public.shipments (id) on delete cascade,
  storage_path  text not null unique,
  mime_type     text not null,
  size_bytes    bigint not null check (size_bytes > 0),
  status        public.file_status not null default 'ready',
  created_at    timestamptz not null default now()
);

------------------------------------------------------------------------------
-- Payments. A submitted proof never marks a booking as paid: only admin_verify_payment does.
------------------------------------------------------------------------------
create type public.payment_status as enum ('submitted', 'verified', 'rejected');

create table public.payments (
  id                      uuid primary key default gen_random_uuid(),
  shipment_id             uuid not null references public.shipments (id) on delete cascade,
  quote_id                uuid not null references public.quotes (id),
  reference               text not null,
  method                  public.payment_method not null,
  payment_account_id      uuid references public.payment_accounts (id),
  transaction_ref         text not null check (char_length(transaction_ref) between 3 and 100),
  amount_claimed_santim   bigint not null check (amount_claimed_santim > 0),
  paid_on                 date not null,
  proof_id                uuid not null unique references public.payment_proofs (id),
  status                  public.payment_status not null default 'submitted',
  flags                   text[] not null default '{}',
  amount_received_santim  bigint check (amount_received_santim >= 0),
  rejection_reason        text,            -- shown to the customer
  verification_note       text,            -- staff only
  verified_by             uuid references public.profiles (id) on delete set null,
  verified_at             timestamptz,
  submit_key              text not null unique,
  decision_key            text unique,
  created_at              timestamptz not null default now()
);
create index payments_shipment_idx on public.payments (shipment_id, created_at desc);
create index payments_txn_idx on public.payments (lower(regexp_replace(transaction_ref, '\s', '', 'g')));

------------------------------------------------------------------------------
-- Payouts ledger (advance now, balance in M6). One of each kind per assignment, ever.
------------------------------------------------------------------------------
create type public.payout_kind as enum ('advance', 'balance');

create table public.payouts (
  id                  uuid primary key default gen_random_uuid(),
  shipment_id         uuid not null references public.shipments (id) on delete cascade,
  assignment_id       uuid not null references public.assignments (id) on delete cascade,
  driver_id           uuid not null references public.driver_profiles (user_id),
  kind                public.payout_kind not null,
  amount_santim       bigint not null check (amount_santim >= 0),
  method              text not null check (method in ('bank_transfer', 'mobile_money', 'cash', 'none')),
  external_reference  text check (char_length(external_reference) <= 100),
  paid_at             timestamptz not null,
  recorded_by         uuid references public.profiles (id) on delete set null,
  idempotency_key     text not null unique,
  created_at          timestamptz not null default now(),
  unique (assignment_id, kind)
);

------------------------------------------------------------------------------
-- Row Level Security
------------------------------------------------------------------------------
alter table public.booking_finance enable row level security;
alter table public.quotes enable row level security;
alter table public.payment_accounts enable row level security;
alter table public.payment_proofs enable row level security;
alter table public.payments enable row level security;
alter table public.payouts enable row level security;
revoke all on public.booking_finance, public.quotes, public.payment_accounts, public.payment_proofs,
  public.payments, public.payouts from anon, authenticated;

grant select on public.booking_finance to authenticated;
create policy booking_finance_staff on public.booking_finance for select to authenticated
  using ((select app.is_admin()));

grant select on public.quotes to authenticated;
create policy quotes_select on public.quotes for select to authenticated
  using ((select app.is_admin())
         or exists (select 1 from public.shipments s where s.id = shipment_id and s.customer_id = (select auth.uid())));

grant select, insert, update on public.payment_accounts to authenticated;
create policy payment_accounts_select on public.payment_accounts for select to authenticated
  using (active or (select app.is_admin()));
create policy payment_accounts_insert on public.payment_accounts for insert to authenticated
  with check ((select app.has_perm('manage_settings')));
create policy payment_accounts_update on public.payment_accounts for update to authenticated
  using ((select app.has_perm('manage_settings')));

-- Customers read their payments through customer_payments() (no staff notes or flags).
grant select on public.payments to authenticated;
create policy payments_staff on public.payments for select to authenticated
  using ((select app.has_perm('verify_payments')));

grant select on public.payment_proofs to authenticated;
create policy payment_proofs_select on public.payment_proofs for select to authenticated
  using ((select app.has_perm('verify_payments'))
         or exists (select 1 from public.shipments s where s.id = shipment_id and s.customer_id = (select auth.uid())));

grant select on public.payouts to authenticated;
create policy payouts_select on public.payouts for select to authenticated
  using (driver_id = (select auth.uid()) or (select app.has_perm('record_payouts')));

select app.publish_realtime('quotes', 'payments', 'payouts', 'booking_finance');

------------------------------------------------------------------------------
-- Storage: payment proofs. Upload only by the owner while the booking awaits payment.
------------------------------------------------------------------------------
create function app.customer_awaits_payment(p_shipment_id text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.shipments s
                  where s.id::text = p_shipment_id and s.customer_id = auth.uid() and s.status = 'awaiting_payment')
$$;
revoke execute on function app.customer_awaits_payment(text) from public, anon;
grant execute on function app.customer_awaits_payment(text) to authenticated;

create policy payment_proofs_upload_own on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and app.customer_awaits_payment((storage.foldername(name))[1]));
create policy payment_proofs_read on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs'
         and (app.customer_owns_shipment((storage.foldername(name))[1]) or (select app.has_perm('verify_payments'))));
create policy payment_proofs_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'payment-proofs' and app.customer_awaits_payment((storage.foldername(name))[1])
         and not exists (select 1 from public.payment_proofs p where p.storage_path = name));

/** Records an uploaded proof (called only by upload-finalise after the file-type check). */
create function public.finalise_payment_proof(p_customer_id uuid, p_storage_path text, p_detected_mime text)
returns table (id uuid, status public.file_status)
language plpgsql security definer
set search_path = ''
as $$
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
  select * into shipment from public.shipments s where s.id::text = split_part(p_storage_path, '/', 1);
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
$$;
revoke execute on function public.finalise_payment_proof(uuid, text, text) from public, anon, authenticated;
grant execute on function public.finalise_payment_proof(uuid, text, text) to service_role;

------------------------------------------------------------------------------
-- Helpers
------------------------------------------------------------------------------
/** Refuses an amount that is not whole birr when finance.whole_birr_only is on (D-32). */
create function app.check_whole_birr(p_santim bigint) returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if coalesce((app.setting('finance.whole_birr_only'))::boolean, false) and p_santim % 100 <> 0 then
    raise exception 'amounts must be whole birr' using errcode = 'check_violation', hint = 'whole_birr_only';
  end if;
end;
$$;
revoke execute on function app.check_whole_birr(bigint) from public, anon, authenticated;

------------------------------------------------------------------------------
-- Staff: quote (transition 5: driver_selected → quoted). Re-quoting while still "quoted"
-- replaces the open quote without a status change.
------------------------------------------------------------------------------
create function public.admin_send_quote(p_shipment_id uuid, p_fee_santim bigint, p_advance_santim bigint)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  s public.shipments;
  a public.assignments;
  quote_id uuid;
  expiry_hours int := (app.setting('quotes.expiry_hours'))::int;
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
revoke execute on function public.admin_send_quote(uuid, bigint, bigint) from public, anon;
grant execute on function public.admin_send_quote(uuid, bigint, bigint) to authenticated;

------------------------------------------------------------------------------
-- Customer: accept the quote (transition 6: quoted → awaiting_payment). Declining is D-35.
------------------------------------------------------------------------------
create function public.customer_accept_quote(p_quote_id uuid) returns public.booking_status
language plpgsql security definer
set search_path = ''
as $$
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
    update public.quotes set status = 'expired' where id = q.id;
    raise exception 'this quote has expired' using errcode = 'check_violation', hint = 'quote_expired';
  end if;
  update public.quotes set status = 'accepted', responded_at = now() where id = q.id;
  return (app.transition_shipment(q.shipment_id, 'awaiting_payment', 'quote accepted')).status;
end;
$$;
revoke execute on function public.customer_accept_quote(uuid) from public, anon;
grant execute on function public.customer_accept_quote(uuid) to authenticated;

------------------------------------------------------------------------------
-- Customer: submit a payment (transition 7: awaiting_payment → payment_review). Never "paid".
-- A transaction reference seen before is flagged, not refused. Repeating with the same key
-- returns the first payment.
------------------------------------------------------------------------------
create function public.customer_submit_payment(p_shipment_id uuid, p jsonb) returns uuid
language plpgsql security definer
set search_path = ''
as $$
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
  select id into existing from public.payments where submit_key = key and shipment_id = p_shipment_id;
  if found then
    return existing;
  end if;

  select * into s from public.shipments where id = p_shipment_id for update;
  if not found or s.customer_id is distinct from auth.uid() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if s.status <> 'awaiting_payment' then
    raise exception 'this booking is not waiting for payment' using errcode = 'check_violation', hint = 'invalid_transition';
  end if;
  select * into q from public.quotes where shipment_id = s.id and status = 'accepted';
  if not found then
    raise exception 'no accepted quote' using errcode = 'check_violation', hint = 'no_quote';
  end if;
  select * into proof from public.payment_proofs where id = nullif(p ->> 'proof_id', '')::uuid and shipment_id = s.id;
  if not found or exists (select 1 from public.payments x where x.proof_id = proof.id) then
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
  if exists (select 1 from public.payments x
              where lower(regexp_replace(x.transaction_ref, '\s', '', 'g')) = lower(regexp_replace(txn, '\s', '', 'g'))) then
    flags := array_append(flags, 'duplicate_txn_ref');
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
$$;
revoke execute on function public.customer_submit_payment(uuid, jsonb) from public, anon;
grant execute on function public.customer_submit_payment(uuid, jsonb) to authenticated;

/** The customer's own payments, without staff notes or internal flags. */
create function public.customer_payments(p_shipment_id uuid)
returns table (id uuid, method public.payment_method, transaction_ref text, amount_claimed_santim bigint, paid_on date,
               status public.payment_status, rejection_reason text, created_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select p.id, p.method, p.transaction_ref, p.amount_claimed_santim, p.paid_on, p.status, p.rejection_reason, p.created_at
    from public.payments p join public.shipments s on s.id = p.shipment_id
   where p.shipment_id = p_shipment_id and s.customer_id = auth.uid()
   order by p.created_at desc
$$;
revoke execute on function public.customer_payments(uuid) from public, anon;
grant execute on function public.customer_payments(uuid) to authenticated;

------------------------------------------------------------------------------
-- Staff: verify or reject a payment (transitions 8 and 9). Idempotent by decision key.
-- D-33: underpaid stays in review (flagged); overpaid is verified and flagged for a refund decision.
------------------------------------------------------------------------------
create function public.admin_verify_payment(
  p_payment_id uuid, p_decision text, p_amount_received_santim bigint, p_reason text, p_note text, p_idempotency_key text
) returns public.payment_status
language plpgsql security definer
set search_path = ''
as $$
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
$$;
revoke execute on function public.admin_verify_payment(uuid, text, bigint, text, text, text) from public, anon;
grant execute on function public.admin_verify_payment(uuid, text, bigint, text, text, text) to authenticated;

------------------------------------------------------------------------------
-- Staff: record the driver's advance (transition 10: paid → advance_paid). Also when the advance
-- is zero (recorded explicitly). Idempotent by key; a second advance is impossible.
------------------------------------------------------------------------------
create function public.admin_record_advance(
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
$$;
revoke execute on function public.admin_record_advance(uuid, text, text, timestamptz, text) from public, anon;
grant execute on function public.admin_record_advance(uuid, text, text, timestamptz, text) to authenticated;

------------------------------------------------------------------------------
-- Driver: own amounts for an assignment (never the fee or the customer total).
------------------------------------------------------------------------------
create function public.driver_assignment_money(p_assignment_id uuid)
returns table (agreed_driver_price_santim bigint, advance_santim bigint, balance_santim bigint,
               advance_paid_at timestamptz, balance_paid_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select a.agreed_driver_price_santim, f.advance_santim, f.driver_balance_santim,
         (select p.paid_at from public.payouts p where p.assignment_id = a.id and p.kind = 'advance'),
         (select p.paid_at from public.payouts p where p.assignment_id = a.id and p.kind = 'balance')
    from public.assignments a
    left join public.booking_finance f on f.assignment_id = a.id
   where a.id = p_assignment_id and a.driver_id = auth.uid()
$$;
revoke execute on function public.driver_assignment_money(uuid) from public, anon;
grant execute on function public.driver_assignment_money(uuid) to authenticated;
