-- A reused transaction reference must be caught however it is typed: "FT-TEST-0001",
-- "ft test 0001" and "FTTEST0001" are the same reference. Compare letters and digits only.
create function app.normalise_txn_ref(p_ref text) returns text
language sql immutable
set search_path = ''
as $$ select regexp_replace(lower(coalesce(p_ref, '')), '[^a-z0-9]', '', 'g') $$;
revoke execute on function app.normalise_txn_ref(text) from public, anon;

drop index public.payments_txn_idx;
create index payments_txn_idx on public.payments (app.normalise_txn_ref(transaction_ref));

create or replace function public.customer_submit_payment(p_shipment_id uuid, p jsonb) returns uuid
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
  if exists (select 1 from public.payments x where app.normalise_txn_ref(x.transaction_ref) = app.normalise_txn_ref(txn)) then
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
