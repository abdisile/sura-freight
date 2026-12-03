-- M8.1 security review: the fixed findings stay fixed (docs/SECURITY_REVIEW.md). Fake data, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- These checks describe the real rule (D-49: staff need the authenticator code), whatever the shared
-- dev project's admin.require_mfa happens to be right now; the transaction is rolled back.
update public.app_settings set value = 'true' where key = 'admin.require_mfa';

insert into public.pending_admins (email, claim) values ('admin.review@example.test', 'fake-claim-review');
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000c701', 'customer.review@example.test', 'authenticated', 'authenticated',
   '{"role":"customer","phone":"+251900007001","full_name":"Fake Customer Review"}'),
  ('00000000-0000-0000-0000-00000000d701', 'driver.review@example.test', 'authenticated', 'authenticated',
   '{"role":"driver","phone":"+251900007002","full_name":"Fake Driver Review"}'),
  ('00000000-0000-0000-0000-00000000a701', 'admin.review@example.test', 'authenticated', 'authenticated',
   '{"full_name":"Fake Admin Review","admin_claim":"fake-claim-review"}');
insert into public.staff_permissions (user_id, permission)
select '00000000-0000-0000-0000-00000000a701', p from unnest(enum_range(null::public.staff_permission)) p;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c701","role":"authenticated"}', true);
create temporary table ship as
select id from public.customer_submit_shipment(jsonb_build_object(
  'goods_description', 'Fake sacks', 'cargo_category', 'general_goods', 'weight_kg', 300, 'quantity', 3,
  'pickup_region', 'addis_ababa', 'pickup_city', 'Addis Ababa', 'delivery_region', 'oromia', 'delivery_city', 'Adama',
  'preferred_collection_date', (current_date + 3)::text, 'preferred_window', 'morning', 'entitlement_confirmed', true));
grant select on ship to authenticated;

-- S-03: the staff note is not on the booking row any more, and customers cannot read it.
select hasnt_column('public', 'shipments', 'admin_note', 'the booking row has no staff note column (customers read every column)');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a701","role":"authenticated","aal":"aal2"}', true);
select public.admin_set_shipment_note((select id from ship), 'Fake internal note: call the customer back');
set local role authenticated;
select is((select count(*)::int from public.shipment_staff_notes where shipment_id = (select id from ship)), 1, 'staff read the note');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c701","role":"authenticated"}', true);
select is((select count(*)::int from public.shipment_staff_notes), 0, 'the customer cannot read the staff note');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d701","role":"authenticated"}', true);
select is((select count(*)::int from public.shipment_staff_notes), 0, 'a driver cannot read the staff note');
reset role;

-- S-02: MFA stays required when the setting is anything but JSON false (e.g. "true" as text).
update public.app_settings set value = '"true"' where key = 'admin.require_mfa';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a701","role":"authenticated","aal":"aal1"}', true);
select is(app.is_admin(), false, 'a password-only staff session is not admin while MFA is required, even if the setting is text');
update public.app_settings set value = 'true' where key = 'admin.require_mfa';

-- D-49: the website asks whether the code step is needed (admin_mfa_required); it fails closed.
select is(public.admin_mfa_required(), true, 'the authenticator code is required while the setting is on');
select is(has_function_privilege('anon', 'public.admin_mfa_required()', 'execute'), false, 'anonymous visitors cannot ask');
update public.app_settings set value = 'false' where key = 'admin.require_mfa';
select is(public.admin_mfa_required(), false, 'switched off (testing), the code step is skipped');
select is(app.is_admin(), true, 'switched off (testing), a password-only staff session counts as admin');
update public.app_settings set value = 'true' where key = 'admin.require_mfa';

-- S-02, S-04: settings are checked when saved.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000a701","role":"authenticated","aal":"aal2"}', true);
select throws_ok($$ select public.admin_update_setting('admin.require_mfa', '"false"', 'test text value') $$,
  '23514', null, 'a boolean setting cannot be saved as text');
select throws_ok($$ select public.admin_update_setting('release.driver_details_after', '"driver_selected"', 'test early release') $$,
  '23514', null, 'exact addresses cannot be released before the payment is verified');

-- S-04: even a setting changed outside the function cannot release details before "paid".
update public.app_settings set value = '"driver_selected"' where key = 'release.driver_details_after';
update public.shipments set status = 'quoted' where id = (select id from ship);
select is(app.details_released((select id from ship)), false, 'details stay hidden before "paid" whatever the setting says');
update public.app_settings set value = '"paid"' where key = 'release.driver_details_after';

-- S-13: a refused change does not reveal the booking reference.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000c701","role":"authenticated"}', true);
create temporary table refusal (message text);
do $$
begin
  perform app.transition_shipment((select id from ship), 'settled', 'skip ahead');
exception when others then
  insert into refusal values (sqlerrm);
end $$;
select ok((select message from refusal) not like '%' || (select reference from public.shipments where id = (select id from ship)) || '%',
  'the refusal message does not contain the booking reference');

-- S-13: a driver cannot move a booking they are not assigned to.
update public.shipments set status = 'advance_paid' where id = (select id from ship);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d701","role":"authenticated"}', true);
select throws_ok($$ select app.transition_shipment((select id from ship), 'collected', 'not my job') $$,
  '42501', null, 'a driver cannot move a booking they are not assigned to');

select * from finish();
rollback;
