-- M3.6 private storage and driver documents. Fake data, rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

select is((select count(*)::int from storage.buckets
  where id in ('driver-documents', 'shipment-photos', 'goods-receipts', 'payment-proofs', 'delivery-evidence')), 5,
  'all five buckets exist');
select is((select count(*)::int from storage.buckets where public), 0, 'no bucket is public');
select is((select count(*)::int from storage.buckets where file_size_limit is null or allowed_mime_types is null), 0,
  'every bucket limits file size and type');
select ok(not exists (select 1 from storage.buckets where 'image/svg+xml' = any(allowed_mime_types) or 'text/html' = any(allowed_mime_types)),
  'no bucket accepts files a browser could run');

select ok(not has_function_privilege('anon', 'public.finalise_driver_document(uuid, public.driver_document_type, text, text, date)', 'execute'),
  'anonymous visitors cannot record documents');
select ok(not has_function_privilege('authenticated', 'public.finalise_driver_document(uuid, public.driver_document_type, text, text, date)', 'execute'),
  'signed-in users cannot record documents themselves (only upload-finalise can)');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where proname = 'finalise_driver_document'),
  'finalise_driver_document is security definer with an empty search_path');

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000d301', 'driver.docs@example.test', 'authenticated', 'authenticated',
   '{"role":"driver","phone":"+251900003001","full_name":"Fake Driver Docs"}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000d301","role":"authenticated"}', true);

select throws_ok($$ insert into public.driver_documents (driver_id, doc_type, storage_path, mime_type, size_bytes)
  values (auth.uid(), 'other', 'x', 'image/png', 1) $$, '42501', null, 'documents cannot be inserted directly');
select throws_ok($$ insert into public.document_access_log (actor_id, document_id, bucket) values (auth.uid(), gen_random_uuid(), 'x') $$,
  '42501', null, 'clients cannot write the access log');

reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select throws_ok($$ select public.finalise_driver_document('00000000-0000-0000-0000-00000000d301', 'health_certificate',
  '00000000-0000-0000-0000-00000000d301/health_certificate/missing.pdf', 'application/pdf') $$,
  'P0002', null, 'a document must point at an uploaded file');
select throws_ok($$ select public.finalise_driver_document('00000000-0000-0000-0000-00000000d301', 'driving_licence',
  '00000000-0000-0000-0000-00000000d999/driving_licence/x.pdf', 'application/pdf', current_date + 30) $$,
  '23514', null, 'a driver cannot claim a file in another folder');

select * from finish();
rollback;
