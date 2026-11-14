-- M3.11 shipments: references, submit rules and who sees what. Fake data, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Same check letter as packages/shared (tests/unit/shipments.test.ts).
select is(app.reference_check_char('261100001'), 'H', 'SQL and the app compute the same check letter');
select matches(app.next_shipment_reference(), '^FE-\d{4}-\d{5,}-[A-Z]$', 'references look like FE-YYMM-NNNNN-K');
select is((select count(*)::int from public.allowed_transitions), 16, 'the 16 transitions of the state machine are listed');
select is((select count(*)::int from public.cargo_categories where not allowed), 2, 'restricted cargo categories are seeded as not allowed');

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000c401', 'customer.ship@example.test', 'authenticated', 'authenticated',
   '{"role":"customer","phone":"+251900004001","full_name":"Fake Customer Ship"}'),
  ('00000000-0000-0000-0000-00000000c402', 'customer.other@example.test', 'authenticated', 'authenticated',
   '{"role":"customer","phone":"+251900004002","full_name":"Fake Customer Other"}'),
  ('00000000-0000-0000-0000-00000000d401', 'driver.ship@example.test', 'authenticated', 'authenticated',
   '{"role":"driver","phone":"+251900004003","full_name":"Fake Driver Ship"}');

create temporary table request as select jsonb_build_object(
  'goods_description', 'Fake sacks of teff', 'cargo_category', 'agricultural_produce', 'weight_kg', 2500, 'quantity', 40,
  'pickup_maps_url', 'https://www.google.com/maps/@9.0301,38.7406,15z', 'pickup_region', 'addis_ababa', 'pickup_city', 'Addis Ababa',
  'delivery_maps_url', 'https://maps.app.goo.gl/fake', 'delivery_region', 'oromia', 'delivery_city', 'Adama',
  'preferred_collection_date', (current_date + 3)::text, 'preferred_window', 'morning', 'entitlement_confirmed', true) as p;
grant select on request to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c401","role":"authenticated"}', true);

select lives_ok($$ select public.customer_submit_shipment((select p from request)) $$, 'a customer can submit a complete request');
select is((select status::text from public.shipments), 'submitted', 'a new request is submitted');
select ok((select pickup_lat = 9.0301 and pickup_lng = 38.7406 and coords_missing from public.shipments),
  'coordinates come from an obvious maps link; a short link is flagged as missing');
select throws_ok($$ select public.customer_submit_shipment((select p || '{"cargo_category":"hazardous_materials"}' from request)) $$,
  '23514', null, 'restricted cargo is refused');
select throws_ok($$ select public.customer_submit_shipment((select p || jsonb_build_object('preferred_collection_date', current_date::text) from request)) $$,
  '23514', null, 'a collection date inside the lead time is refused');
select throws_ok($$ select public.customer_submit_shipment((select p || '{"entitlement_confirmed":false}' from request)) $$,
  '23514', null, 'the entitlement confirmation is required');
select throws_ok($$ update public.shipments set status = 'paid' $$, '42501', null, 'customers cannot change the status directly');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c402","role":"authenticated"}', true);
select is((select count(*)::int from public.shipments), 0, 'another customer sees no shipments of others');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d401","role":"authenticated"}', true);
select is((select count(*)::int from public.shipments), 0, 'drivers get zero rows from shipments');
select throws_ok($$ select public.customer_submit_shipment((select p from request)) $$, '42501', null, 'drivers cannot submit requests');

reset role;
select throws_ok($$ delete from public.shipment_status_history $$, '42501', null,
  'status history is append-only, even for the database owner');

select * from finish();
rollback;
