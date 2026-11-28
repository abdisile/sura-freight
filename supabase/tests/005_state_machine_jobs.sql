-- M4.1 state machine matrix, M4.3 job post columns, M4.9 notification payloads. Fake data, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Fake users: a customer, a driver and an admin with every permission and MFA.
insert into public.pending_admins (email, claim) values ('admin.machine@example.test', 'fake-claim-machine');
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000c501', 'customer.machine@example.test', 'authenticated', 'authenticated',
   '{"role":"customer","phone":"+251900005001","full_name":"Fake Customer Machine"}'),
  ('00000000-0000-0000-0000-00000000d501', 'driver.machine@example.test', 'authenticated', 'authenticated',
   '{"role":"driver","phone":"+251900005002","full_name":"Fake Driver Machine"}'),
  ('00000000-0000-0000-0000-00000000a501', 'admin.machine@example.test', 'authenticated', 'authenticated',
   '{"full_name":"Fake Admin Machine","admin_claim":"fake-claim-machine"}');
insert into public.staff_permissions (user_id, permission)
select '00000000-0000-0000-0000-00000000a501', p from unnest(enum_range(null::public.staff_permission)) p;

-- A booking created the normal way.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c501","role":"authenticated"}', true);
create temporary table ship as
select id from public.customer_submit_shipment(jsonb_build_object(
  'goods_description', 'Fake crates', 'cargo_category', 'general_goods', 'weight_kg', 500, 'quantity', 5,
  'pickup_region', 'addis_ababa', 'pickup_city', 'Addis Ababa', 'delivery_region', 'amhara', 'delivery_city', 'Bahir Dar',
  'preferred_collection_date', (current_date + 3)::text, 'preferred_window', 'full_day', 'entitlement_confirmed', true));

-- The driver holds the job, as in real life: a vehicle, a job post, a bid and an active assignment.
-- (M8.1: the state machine refuses driver changes on a booking the driver is not assigned to.)
insert into public.vehicles (driver_id, category_code, brand, model, plate_number, capacity_kg, odometer)
values ('00000000-0000-0000-0000-00000000d501', 'medium_truck', 'Isuzu', 'FSR', 'AA305001', 8000, 1000);
insert into public.job_posts (job_code, shipment_id, goods_summary, cargo_category, weight_kg, quantity, pickup_region,
                              pickup_city, delivery_region, delivery_city, collection_date, collection_window, bid_deadline)
select 'JOB-MATRIX', id, 'Fake crates', 'general_goods', 500, 5, 'addis_ababa', 'Addis Ababa', 'amhara', 'Bahir Dar',
       current_date + 3, 'full_day', now() + interval '1 day' from ship;
insert into public.bids (job_post_id, driver_id, vehicle_id, price_santim, available_from)
select j.id, '00000000-0000-0000-0000-00000000d501', v.id, 100000, current_date + 3
  from public.job_posts j, public.vehicles v where j.job_code = 'JOB-MATRIX' and v.plate_number = 'AA305001';
insert into public.assignments (shipment_id, job_post_id, bid_id, driver_id, vehicle_id, agreed_driver_price_santim)
select j.shipment_id, j.id, b.id, b.driver_id, b.vehicle_id, b.price_santim
  from public.job_posts j join public.bids b on b.job_post_id = j.id where j.job_code = 'JOB-MATRIX';

-- Every (from, to, role): the change must succeed exactly when allowed_transitions lists it.
create temporary table matrix (from_s text, to_s text, actor text, expected boolean, got boolean);
do $$
declare
  f public.booking_status;
  t public.booking_status;
  a text;
  ok boolean;
  shipment uuid := (select id from ship);
begin
  foreach f in array enum_range(null::public.booking_status) loop
    foreach t in array enum_range(null::public.booking_status) loop
      foreach a in array array['customer', 'driver', 'admin'] loop
        perform set_config('request.jwt.claims', json_build_object(
          'sub', case a when 'customer' then '00000000-0000-0000-0000-00000000c501'
                        when 'driver' then '00000000-0000-0000-0000-00000000d501'
                        else '00000000-0000-0000-0000-00000000a501' end,
          'role', 'authenticated', 'aal', 'aal2')::text, true);
        update public.shipments set status = f where id = shipment;
        begin
          perform app.transition_shipment(shipment, t, 'matrix test');
          ok := true;
        exception when others then
          ok := false;
        end;
        insert into matrix values (f, t, a,
          exists (select 1 from public.allowed_transitions x where x.from_status = f and x.to_status = t and x.actor = a::public.app_role), ok);
      end loop;
    end loop;
  end loop;
end $$;

select is((select count(*)::int from matrix where expected is distinct from got), 0,
  'every (from, to, role) combination behaves exactly as the state machine lists');
select is((select count(*)::int from matrix where got), 15,
  'only the 15 listed changes after "submitted" are possible; skipping or going back is refused');
select is((select count(*)::int from public.shipment_status_history where reason = 'matrix test'), 15,
  'every change writes a history row');
select is((select count(*)::int from public.audit_log where action = 'shipment.transition' and reason = 'matrix test'), 15,
  'every change writes an audit row');
select is((select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-00000000c501'
             and params ?& array['reference', 'status'] and params - 'reference' - 'status' = '{}'::jsonb), 15,
  'the customer is notified of each change with only the reference and status');

select throws_ok($$ select app.notify('00000000-0000-0000-0000-00000000c501', 'x', 'notify.x', '{"phone":"+251911000000"}') $$,
  '23514', null, 'notifications refuse personal data (only reference, job code or status)');

select is(
  (select array_agg(column_name::text order by column_name) from information_schema.columns
    where table_schema = 'public' and table_name = 'job_posts'
      and column_name ~ '(customer|phone|name|maps|direction|address|photo|receipt|(^|_)lat($|_)|(^|_)lng($|_))'),
  null,
  'job_posts has no column for customer identity, exact address, coordinates, directions, photos or receipts');

select * from finish();
rollback;
