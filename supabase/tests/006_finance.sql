-- M5 finance rules in the table definitions. Uses copies of the real tables (same columns, checks,
-- generated columns and unique indexes; no foreign keys) so each rule is tested in isolation.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create temporary table finance (like public.booking_finance including all);
create temporary table payout (like public.payouts including all);

-- Worked example from the brief, page 5 (amounts in santim).
insert into finance (shipment_id, assignment_id, driver_price_santim, business_fee_santim, advance_santim)
values (gen_random_uuid(), gen_random_uuid(), 1000000, 150000, 300000);
select is((select customer_total_santim from finance), 1150000::bigint, 'customer total = driver price + fee (10,000 + 1,500 = 11,500 birr)');
select is((select driver_balance_santim from finance), 700000::bigint, 'driver balance = driver price − advance (10,000 − 3,000 = 7,000 birr)');

select throws_ok($$ insert into finance (shipment_id, assignment_id, driver_price_santim, business_fee_santim, advance_santim)
  values (gen_random_uuid(), gen_random_uuid(), 1000000, -1, 0) $$, '23514', null, 'a negative fee is refused by the database');
select throws_ok($$ insert into finance (shipment_id, assignment_id, driver_price_santim, business_fee_santim, advance_santim)
  values (gen_random_uuid(), gen_random_uuid(), 1000000, 0, 1000001) $$, '23514', null, 'an advance above the driver price is refused');
select throws_ok($$ insert into finance (shipment_id, assignment_id, driver_price_santim, business_fee_santim, advance_santim)
  values (gen_random_uuid(), gen_random_uuid(), 1000000, 0, -1) $$, '23514', null, 'a negative advance is refused');
select throws_ok($$ update finance set customer_total_santim = 1 $$, '428C9', null, 'the total cannot be written, only calculated');

-- One advance per assignment, ever.
insert into payout (shipment_id, assignment_id, driver_id, kind, amount_santim, method, paid_at, idempotency_key)
values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000aa', gen_random_uuid(), 'advance', 300000, 'bank_transfer', now(), 'k1');
select throws_ok($$ insert into payout (shipment_id, assignment_id, driver_id, kind, amount_santim, method, paid_at, idempotency_key)
  values (gen_random_uuid(), '00000000-0000-0000-0000-0000000000aa', gen_random_uuid(), 'advance', 300000, 'cash', now(), 'k2') $$,
  '23505', null, 'a second advance for the same assignment is impossible');

select is(
  (select array_agg(column_name::text order by column_name) from information_schema.columns
    where table_schema = 'public' and table_name = 'quotes' and column_name ~ '(driver|fee|advance|balance)'),
  null, 'quotes (what customers read) have no driver price, fee, advance or balance');

select ok(not has_function_privilege('authenticated', 'public.finalise_payment_proof(uuid, text, text)', 'execute'),
  'only the upload-finalise function can record payment proofs');

select * from finish();
rollback;
