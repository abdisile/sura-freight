-- M3.3 drivers and vehicles: who can see and change what. Fake data, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000d001', 'driver.one@example.test', 'authenticated', 'authenticated',
   '{"role":"driver","phone":"+251900001001","full_name":"Fake Driver One"}'),
  ('00000000-0000-0000-0000-00000000d002', 'driver.two@example.test', 'authenticated', 'authenticated',
   '{"role":"driver","phone":"+251900001002","full_name":"Fake Driver Two"}'),
  ('00000000-0000-0000-0000-00000000c001', 'customer.one@example.test', 'authenticated', 'authenticated',
   '{"role":"customer","phone":"+251900001003","full_name":"Fake Customer"}');

-- 1–2 automatic draft profile for drivers only
select is((select approval_status::text from public.driver_profiles where user_id = '00000000-0000-0000-0000-00000000d001'), 'draft',
  'a new driver gets a draft driver profile');
select is((select count(*)::int from public.driver_profiles where user_id = '00000000-0000-0000-0000-00000000c001'), 0,
  'customers get no driver profile');

-- As driver one -----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d001","role":"authenticated"}', true);

select is((select count(*)::int from public.driver_profiles), 1, 'a driver sees only their own driver profile');
select lives_ok($$ update public.driver_profiles set licence_number = 'ET-12345', licence_expiry = current_date + 365,
  driving_experience_years = 6, familiar_regions = '{oromia,addis_ababa}', emergency_contact_name = 'Fake Contact',
  emergency_contact_phone = '+251911000000' where user_id = auth.uid() $$, 'a driver can fill in their details');
select throws_ok($$ update public.driver_profiles set familiar_regions = '{atlantis}' where user_id = auth.uid() $$,
  '23514', null, 'unknown regions are refused');
select throws_ok($$ update public.driver_profiles set approval_status = 'approved' where user_id = auth.uid() $$,
  '42501', null, 'a driver cannot approve themselves');
select throws_ok($$ update public.driver_profiles set review_note = 'looks great' where user_id = auth.uid() $$,
  '42501', null, 'a driver cannot write review fields');
select throws_ok($$ insert into public.driver_profiles (user_id) values ('00000000-0000-0000-0000-00000000c001') $$,
  '42501', null, 'clients cannot create driver profiles');

select throws_ok($$ select public.driver_submit_for_review() $$, '23514', null,
  'cannot submit for review without a vehicle');

select lives_ok($$ insert into public.vehicles (driver_id, category_code, brand, model, plate_number, capacity_kg, odometer)
  values (auth.uid(), 'medium_truck', 'Isuzu', 'FSR', 'aa 3 12345', 8000, 120000) $$, 'a driver can add their vehicle');
select is((select plate_number from public.vehicles where driver_id = auth.uid()), 'AA312345', 'plate numbers are stored without spaces, upper-case');
select throws_ok($$ insert into public.vehicles (driver_id, category_code, brand, model, plate_number, capacity_kg, odometer)
  values (auth.uid(), 'small_van', 'Toyota', 'Hiace', 'AA399999', 1200, 5000) $$, '23514', null,
  'the vehicle limit (1 per driver, D-14) is enforced');
select throws_ok($$ insert into public.vehicles (driver_id, category_code, brand, model, plate_number, capacity_kg, odometer)
  values ('00000000-0000-0000-0000-00000000d002', 'small_van', 'Toyota', 'Hiace', 'AA388888', 1200, 5000) $$, '42501', null,
  'a driver cannot add a vehicle to another driver');
select throws_ok($$ update public.vehicles set status = 'approved' where driver_id = auth.uid() $$,
  '42501', null, 'a driver cannot approve their vehicle');

select throws_ok($$ select public.driver_submit_for_review() $$, '23514', null,
  'cannot submit for review without the required documents');

-- Fake document records (as the database owner; in the app they come only through upload-finalise).
reset role;
insert into public.driver_documents (driver_id, doc_type, storage_path, mime_type, size_bytes, expiry_date)
select '00000000-0000-0000-0000-00000000d001', t, '00000000-0000-0000-0000-00000000d001/' || t || '/fake.pdf', 'application/pdf', 100,
       case when t = 'driving_licence' then current_date + 365 end
  from unnest(app.required_driver_documents()) t;
set local role authenticated;

select is(public.driver_submit_for_review()::text, 'pending', 'a complete registration can be submitted');
select is((select count(*)::int from public.audit_log where action = 'driver.submit'
  and entity_id = '00000000-0000-0000-0000-00000000d001'), 0, 'drivers cannot read the audit log');
select is_empty($$ update public.driver_profiles set licence_number = 'CHANGED' where user_id = auth.uid() returning 1 $$,
  'details are locked while the review is pending');
select is_empty($$ update public.vehicles set capacity_kg = 1 where driver_id = auth.uid() returning 1 $$,
  'the vehicle is locked while the review is pending');
select throws_ok($$ select public.driver_submit_for_review() $$, '23514', null, 'cannot submit twice');

-- As driver two: sees nothing of driver one ------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d002","role":"authenticated"}', true);
select is((select count(*)::int from public.vehicles), 0, 'a driver cannot see another driver''s vehicles');
select is((select count(*)::int from public.driver_profiles where user_id = '00000000-0000-0000-0000-00000000d001'), 0,
  'a driver cannot see another driver''s profile');

-- As the customer: sees no driver data, can still read the lookups ---------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c001","role":"authenticated"}', true);
select is((select count(*)::int from public.driver_profiles) + (select count(*)::int from public.vehicles), 0,
  'customers see no driver profiles or vehicles');
select is((select count(*)::int from public.vehicle_categories), 4, 'signed-in users can read vehicle categories');

-- The audit row exists (checked as the owner)
reset role;
select is((select count(*)::int from public.audit_log where action = 'driver.submit'
  and entity_id = '00000000-0000-0000-0000-00000000d001'), 1, 'submitting for review is audited');

select * from finish();
rollback;
