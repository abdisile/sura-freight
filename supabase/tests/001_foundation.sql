-- M2.7 foundation: sign-up trigger, profile isolation, role protection, settings, audit log, admin MFA.
-- All users are fake and the transaction is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- These checks describe the real rule (D-49: staff need the authenticator code), whatever the shared
-- dev project's admin.require_mfa happens to be right now; the transaction is rolled back.
update public.app_settings set value = 'true' where key = 'admin.require_mfa';

-- The phone rule is checked at commit; check it per statement inside this test.
set constraints profiles_phone_required immediate;

-- Fake users ---------------------------------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'cust.a@example.test', 'authenticated', 'authenticated',
   '{"role":"admin","phone":"+251900000001","full_name":"Fake Customer A","preferred_language":"am"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'driver.b@example.test', 'authenticated', 'authenticated',
   '{"role":"driver","phone":"+251900000002","full_name":"Fake Driver B","preferred_language":"xx"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'admin.c@example.test', 'authenticated', 'authenticated',
   '{"role":"customer","phone":"+251900000003","full_name":"Fake Admin C"}');

-- 1–4: sign-up trigger
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'customer',
  'requesting the admin role at sign-up creates a customer');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000b1'), 'driver',
  'driver sign-up creates a driver');
select is((select preferred_language from public.profiles where id = '00000000-0000-0000-0000-0000000000b1'), null,
  'unsupported language is ignored');
select throws_ok(
  $$ insert into auth.users (id, email, aud, role, raw_user_meta_data)
     values ('00000000-0000-0000-0000-0000000000d1', 'nophone@example.test', 'authenticated', 'authenticated', '{"role":"customer"}') $$,
  '23514', null, 'customers must have a phone number');

-- 5: phone is unique
select throws_ok(
  $$ insert into auth.users (id, email, aud, role, raw_user_meta_data)
     values ('00000000-0000-0000-0000-0000000000e1', 'dup@example.test', 'authenticated', 'authenticated',
             '{"role":"customer","phone":"+251900000001"}') $$,
  '23505', null, 'a phone number can belong to only one account');

-- 21–23: admins come only from the service-role staff list (scripts/create-admin.mjs)
insert into public.pending_admins (email, claim) values ('admin.f@example.test', 'fake-claim-f');
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'admin.f@example.test', 'authenticated', 'authenticated',
   '{"full_name":"Fake Admin F","role":"customer","admin_claim":"fake-claim-f"}');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000f1'), 'admin',
  'an email on the staff list becomes an admin account');
select is((select phone from public.profiles where id = '00000000-0000-0000-0000-0000000000f1'), null,
  'admins get no phone (no phone sign-in for admins)');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'customer',
  'asking for admin in client-controlled metadata still creates a customer');

-- M8.1 (S-14): an email on the staff list is not enough; the sign-up must carry the one-time code.
insert into public.pending_admins (email, claim) values ('admin.g@example.test', 'only-the-script-knows-this');
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f2', 'admin.g@example.test', 'authenticated', 'authenticated',
   '{"full_name":"Stranger G","role":"customer","phone":"+251900000009","admin_claim":"a-guess"}');
select is((select role::text from public.profiles where id = '00000000-0000-0000-0000-0000000000f2'), 'customer',
  'signing up with a staff-list email but without the one-time code gives a normal account');

-- Promote C to admin the way scripts/create-admin.ts will (service-side, not via the API).
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000c1';
insert into public.staff_permissions (user_id, permission) values ('00000000-0000-0000-0000-0000000000c1', 'manage_settings');

-- As customer A ------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal1"}', true);

select is((select count(*)::int from public.profiles), 1, 'a customer sees only their own profile');
select throws_ok($$ update public.profiles set role = 'admin' where id = auth.uid() $$,
  '42501', null, 'a customer cannot change their own role');
select lives_ok($$ update public.profiles set full_name = 'Fake Customer A2' where id = auth.uid() $$,
  'a customer can update their own name');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-0000000000b1'), 0,
  'a customer cannot read a driver''s profile');
select is((select count(*)::int from public.app_settings where not is_public), 0,
  'non-public settings are hidden from customers');
select is((select count(*)::int from public.audit_log), 0, 'customers cannot read the audit log');
select throws_ok($$ insert into public.audit_log (action, entity) values ('fake', 'fake') $$,
  '42501', null, 'clients cannot write to the audit log');
select throws_ok($$ select public.admin_update_setting('tracking.interval_s', '30', 'trying') $$,
  '42501', null, 'a customer cannot change settings');
select throws_ok($$ select app.audit('fake', 'fake', null) $$,
  '42501', null, 'clients cannot call the audit helper directly');

-- As admin C without MFA -----------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal1"}', true);
select is(app.is_admin(), false, 'an admin without MFA (aal1) is not treated as admin');
select throws_ok($$ select public.admin_update_setting('tracking.interval_s', '30', 'trying') $$,
  '42501', null, 'admin actions are refused without MFA');

-- As admin C with MFA ---------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from public.profiles where id in (
  '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1')), 3,
  'an MFA-verified admin sees all profiles');
select lives_ok($$ select public.admin_update_setting('tracking.interval_s', '30', 'test change') $$,
  'an MFA-verified admin with manage_settings can change a setting');
select is((select count(*)::int from public.audit_log where action = 'setting.update' and entity_id = 'tracking.interval_s'
            and actor_id = '00000000-0000-0000-0000-0000000000c1'), 1,
  'the setting change is audited');

-- Append-only, even for the database owner -----------------------------------
reset role;
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'the audit log cannot be deleted, even by the owner');

select * from finish();
rollback;
