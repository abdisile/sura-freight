-- M3.6 Private file storage and driver documents (ARCHITECTURE.md §5, brief page 3, D-11, D-12).
-- All buckets are private: no file is ever reachable by a public URL. Access is through
-- short-lived signed URLs, which Storage only issues to someone its policies allow to read.
-- Policies for the shipment, payment and delivery buckets arrive with their tables (M3.11, M5, M6).

------------------------------------------------------------------------------
-- Buckets (created here, never in a dashboard)
------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('driver-documents',  'driver-documents',  false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('shipment-photos',   'shipment-photos',   false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('goods-receipts',    'goods-receipts',    false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('payment-proofs',    'payment-proofs',    false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('delivery-evidence', 'delivery-evidence', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

------------------------------------------------------------------------------
-- Driver documents
------------------------------------------------------------------------------
create type public.driver_document_type as enum ('driving_licence', 'health_certificate', 'vehicle_registration', 'other');
create type public.document_status as enum ('pending_review', 'approved', 'rejected');

create table public.driver_documents (
  id            uuid primary key default gen_random_uuid(),
  driver_id     uuid not null references public.driver_profiles (user_id) on delete cascade,
  doc_type      public.driver_document_type not null,
  storage_path  text not null unique,
  mime_type     text not null,
  size_bytes    bigint not null check (size_bytes > 0),
  expiry_date   date,
  status        public.document_status not null default 'pending_review',
  review_note   text,
  reviewed_by   uuid references public.profiles (id) on delete set null,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);
comment on table public.driver_documents is
  'Driver documents stored in the private driver-documents bucket. Rows are added only by driver_add_document(); review fields are staff-only.';
create index driver_documents_driver_idx on public.driver_documents (driver_id, doc_type, created_at desc);

-- Who opened which document, when and why (D-11). Written only by the document-url Edge Function.
create table public.document_access_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor_id    uuid not null,
  document_id uuid not null,
  bucket      text not null,
  purpose     text
);
comment on table public.document_access_log is 'Audited access to sensitive documents (identity, health). Append-only.';
create trigger document_access_log_append_only before update or delete on public.document_access_log
  for each row execute function app.forbid_change();

------------------------------------------------------------------------------
-- Row Level Security
------------------------------------------------------------------------------
alter table public.driver_documents enable row level security;
alter table public.document_access_log enable row level security;
revoke all on public.driver_documents, public.document_access_log from anon, authenticated;

-- Drivers see their own document records; staff with verify_documents see all. The files themselves
-- are only reachable through Storage policies (own folder) or the audited document-url function.
grant select on public.driver_documents to authenticated;
create policy driver_documents_select on public.driver_documents for select to authenticated
  using (driver_id = (select auth.uid()) or (select app.has_perm('verify_documents')));

grant select on public.document_access_log to authenticated;
create policy document_access_log_select on public.document_access_log for select to authenticated
  using ((select app.has_perm('verify_documents')));

------------------------------------------------------------------------------
-- Storage policies: driver-documents bucket
-- Path: <driver user id>/<document type>/<random name>.<ext>
------------------------------------------------------------------------------
create policy driver_documents_upload_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'driver-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[2] in ('driving_licence', 'health_certificate', 'vehicle_registration', 'other')
    and (select app.driver_can_edit())
  );

create policy driver_documents_read_own on storage.objects for select to authenticated
  using (bucket_id = 'driver-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy driver_documents_delete_own on storage.objects for delete to authenticated
  using (
    bucket_id = 'driver-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select app.driver_can_edit())
    -- A file already recorded as a document stays (history for the review).
    and not exists (select 1 from public.driver_documents d where d.storage_path = name)
  );

------------------------------------------------------------------------------
-- RPC: record an uploaded document
------------------------------------------------------------------------------
/**
 * Called by the app after uploading a file to its own folder in driver-documents. Checks that the
 * file really exists there and belongs to the caller, and takes type and size from Storage itself
 * (never from the client). Replacing a document adds a new row; earlier rows stay for the review.
 */
create function public.driver_add_document(p_doc_type public.driver_document_type, p_storage_path text, p_expiry_date date default null)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  obj record;
  new_id uuid;
begin
  if app.role() is distinct from 'driver' or not app.driver_can_edit() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if split_part(p_storage_path, '/', 1) <> auth.uid()::text or split_part(p_storage_path, '/', 2) <> p_doc_type::text then
    raise exception 'wrong folder' using errcode = 'check_violation', hint = 'wrong_folder';
  end if;
  if p_expiry_date is not null and p_expiry_date <= current_date then
    raise exception 'document already expired' using errcode = 'check_violation', hint = 'expired';
  end if;
  if p_doc_type = 'driving_licence' and p_expiry_date is null then
    raise exception 'licence needs an expiry date' using errcode = 'check_violation', hint = 'expiry_required';
  end if;

  select o.metadata ->> 'mimetype' as mime, (o.metadata ->> 'size')::bigint as size
    into obj
    from storage.objects o
   where o.bucket_id = 'driver-documents' and o.name = p_storage_path and o.owner_id = auth.uid()::text;
  if not found then
    raise exception 'file not found' using errcode = 'no_data_found', hint = 'file_missing';
  end if;

  insert into public.driver_documents (driver_id, doc_type, storage_path, mime_type, size_bytes, expiry_date)
  values (auth.uid(), p_doc_type, p_storage_path, coalesce(obj.mime, 'application/octet-stream'), coalesce(obj.size, 1), p_expiry_date)
  returning id into new_id;

  perform app.audit('driver_document.add', 'driver_documents', new_id::text, null,
                    jsonb_build_object('doc_type', p_doc_type, 'size', obj.size, 'mime', obj.mime));
  return new_id;
end;
$$;

revoke execute on function public.driver_add_document(public.driver_document_type, text, date) from public, anon;
grant execute on function public.driver_add_document(public.driver_document_type, text, date) to authenticated;
