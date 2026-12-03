-- M9: staff manage each other's permissions through admin_set_staff_permission(). Fake data, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- These checks describe the real rule (D-49: staff need the authenticator code), whatever the shared
-- dev project's admin.require_mfa happens to be right now; the transaction is rolled back.
update public.app_settings set value = 'true' where key = 'admin.require_mfa';

insert into public.pending_admins (email, claim) values
  ('admin.staffa@example.test', 'fake-claim-staff-a'),
  ('admin.staffb@example.test', 'fake-claim-staff-b');
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000a801', 'admin.staffa@example.test', 'authenticated', 'authenticated',
   '{"full_name":"Fake Staff A","admin_claim":"fake-claim-staff-a"}'),
  ('00000000-0000-0000-0000-00000000a802', 'admin.staffb@example.test', 'authenticated', 'authenticated',
   '{"full_name":"Fake Staff B","admin_claim":"fake-claim-staff-b"}'),
  ('00000000-0000-0000-0000-00000000c801', 'customer.staff@example.test', 'authenticated', 'authenticated',
   '{"role":"customer","phone":"+251900008001","full_name":"Fake Customer Staff"}');
insert into public.staff_permissions (user_id, permission)
select '00000000-0000-0000-0000-00000000a801', p from unnest(enum_range(null::public.staff_permission)) p;

-- Staff B has no permissions: refused, even with the authenticator step.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a802","role":"authenticated","aal":"aal2"}', true);
select throws_ok($$ select public.admin_set_staff_permission('00000000-0000-0000-0000-00000000a802', 'verify_payments', true, 'giving myself access') $$,
  '42501', null, 'staff without manage_staff cannot change permissions');

-- Staff A without the authenticator step: refused.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a801","role":"authenticated","aal":"aal1"}', true);
select throws_ok($$ select public.admin_set_staff_permission('00000000-0000-0000-0000-00000000a802', 'verify_payments', true, 'needs to check payments') $$,
  '42501', null, 'a password-only session cannot change permissions');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a801","role":"authenticated","aal":"aal2"}', true);
select is(public.admin_set_staff_permission('00000000-0000-0000-0000-00000000a802', 'verify_payments', true, 'needs to check payments'), true,
  'a staff manager can give a permission');
select is((select granted_by from public.staff_permissions where user_id = '00000000-0000-0000-0000-00000000a802' and permission = 'verify_payments'),
  '00000000-0000-0000-0000-00000000a801'::uuid, 'who gave it is recorded');
select is(public.admin_set_staff_permission('00000000-0000-0000-0000-00000000a802', 'verify_payments', true, 'again'), false,
  'giving it again changes nothing');
select is((select count(*)::int from public.audit_log where action = 'staff.permission_grant' and entity_id = '00000000-0000-0000-0000-00000000a802'), 1,
  'the change is audited once, with its reason');
select throws_ok($$ select public.admin_set_staff_permission('00000000-0000-0000-0000-00000000a802', 'record_payouts', true, ' ') $$,
  '23514', null, 'a reason is required');
select throws_ok($$ select public.admin_set_staff_permission('00000000-0000-0000-0000-00000000c801', 'verify_payments', true, 'not staff') $$,
  '23514', null, 'only staff accounts can get permissions');
select throws_ok($$ select public.admin_set_staff_permission('00000000-0000-0000-0000-00000000a801', 'manage_staff', false, 'oops') $$,
  '23514', null, 'nobody can remove their own staff management');
select is(public.admin_set_staff_permission('00000000-0000-0000-0000-00000000a802', 'verify_payments', false, 'moved to another team'), true,
  'a permission can be removed');

-- A staff member who gave permissions can leave: the grant stays, without the pointer.
select public.admin_set_staff_permission('00000000-0000-0000-0000-00000000a802', 'manage_jobs', true, 'handles jobs');
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-00000000a801';
select is((select granted_by from public.staff_permissions where user_id = '00000000-0000-0000-0000-00000000a802' and permission = 'manage_jobs'), null::uuid,
  'deleting the giver keeps the permission (giver cleared)');

select * from finish();
rollback;
