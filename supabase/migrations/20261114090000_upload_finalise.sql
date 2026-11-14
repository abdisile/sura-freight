-- M3.7 Upload finalising (ARCHITECTURE.md §5, D-12).
-- A file becomes a document only through the upload-finalise Edge Function, which reads the
-- file's first bytes ("magic bytes") and passes the detected type here. The app cannot record a
-- document itself any more, so the server-side type check cannot be skipped.

-- Files wait in pending_scan when malware scanning is required (uploads.scan_required, D-12).
alter type public.document_status add value if not exists 'pending_scan' before 'pending_review';

drop function public.driver_add_document(public.driver_document_type, text, date);

/**
 * Records an uploaded driver document. Callable only by the service role (the upload-finalise
 * function), which has already verified who the caller is. Safe to call twice for the same file:
 * the second call returns the first row's id.
 */
create function public.finalise_driver_document(
  p_driver_id uuid,
  p_doc_type public.driver_document_type,
  p_storage_path text,
  p_detected_mime text,
  p_expiry_date date default null
) returns table (id uuid, status public.document_status)
language plpgsql security definer
set search_path = ''
as $$
declare
  obj record;
  existing record;
  new_status public.document_status;
  new_id uuid;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if not exists (
    select 1 from public.profiles p join public.driver_profiles d on d.user_id = p.id
     where p.id = p_driver_id and p.role = 'driver' and d.approval_status in ('draft', 'changes_requested')
  ) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege', hint = 'not_editable';
  end if;
  if split_part(p_storage_path, '/', 1) <> p_driver_id::text or split_part(p_storage_path, '/', 2) <> p_doc_type::text then
    raise exception 'wrong folder' using errcode = 'check_violation', hint = 'wrong_folder';
  end if;

  select d.id, d.driver_id, d.status into existing from public.driver_documents d where d.storage_path = p_storage_path;
  if found then
    if existing.driver_id <> p_driver_id then
      raise exception 'wrong folder' using errcode = 'check_violation', hint = 'wrong_folder';
    end if;
    return query select existing.id, existing.status;
    return;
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
   where o.bucket_id = 'driver-documents' and o.name = p_storage_path and o.owner_id = p_driver_id::text;
  if not found then
    raise exception 'file not found' using errcode = 'no_data_found', hint = 'file_missing';
  end if;
  if p_detected_mime is null or p_detected_mime is distinct from obj.mime then
    raise exception 'file content does not match its type' using errcode = 'check_violation', hint = 'type_mismatch';
  end if;
  if obj.size is null or obj.size <= 0 or obj.size > coalesce((app.setting('uploads.max_bytes'))::bigint, 10485760) then
    raise exception 'file too large' using errcode = 'check_violation', hint = 'too_large';
  end if;

  new_status := case when coalesce((app.setting('uploads.scan_required'))::boolean, true)
                     then 'pending_scan'::public.document_status
                     else 'pending_review'::public.document_status end;

  insert into public.driver_documents (driver_id, doc_type, storage_path, mime_type, size_bytes, expiry_date, status)
  values (p_driver_id, p_doc_type, p_storage_path, obj.mime, obj.size, p_expiry_date, new_status)
  returning driver_documents.id into new_id;

  insert into public.audit_log (actor_id, actor_role, action, entity, entity_id, details)
  values (p_driver_id, 'driver', 'driver_document.add', 'driver_documents', new_id::text,
          jsonb_build_object('doc_type', p_doc_type, 'size', obj.size, 'mime', obj.mime, 'status', new_status));

  return query select new_id, new_status;
end;
$$;

revoke execute on function public.finalise_driver_document(uuid, public.driver_document_type, text, text, date) from public, anon, authenticated;
grant execute on function public.finalise_driver_document(uuid, public.driver_document_type, text, text, date) to service_role;
