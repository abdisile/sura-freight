-- M3.9 audited document access and M3.10 staff review of drivers (ARCHITECTURE.md §3.2, §5; D-11, D-15).

------------------------------------------------------------------------------
-- Document access (used by the document-url Edge Function)
------------------------------------------------------------------------------
/**
 * Allows the owner, or staff with verify_documents (MFA-verified, D-49), to open a document, and
 * logs every access (D-11). Returns where the file is; the Edge Function turns that into a
 * short-lived signed URL. Nobody else gets anything.
 */
create function public.issue_document_access(p_document_id uuid, p_purpose text default null)
returns table (bucket text, storage_path text, mime_type text, ttl_seconds int)
language plpgsql security definer
set search_path = ''
as $$
declare
  doc public.driver_documents;
begin
  select * into doc from public.driver_documents d where d.id = p_document_id;
  if not found or (doc.driver_id is distinct from auth.uid() and not app.has_perm('verify_documents')) then
    -- Same answer for "missing" and "not yours", so ids cannot be probed.
    raise exception 'not allowed' using errcode = 'insufficient_privilege', hint = 'not_allowed';
  end if;
  if doc.status = 'pending_scan' and doc.driver_id is distinct from auth.uid() then
    raise exception 'file not scanned yet' using errcode = 'check_violation', hint = 'pending_scan';
  end if;

  insert into public.document_access_log (actor_id, document_id, bucket, purpose)
  values (auth.uid(), doc.id, 'driver-documents', left(coalesce(p_purpose, 'view'), 200));

  return query select 'driver-documents'::text, doc.storage_path, doc.mime_type,
    least(greatest(coalesce((app.setting('storage.signed_url_ttl_s'))::int, 120), 10), 600);
end;
$$;
revoke execute on function public.issue_document_access(uuid, text) from public, anon;
grant execute on function public.issue_document_access(uuid, text) to authenticated;

------------------------------------------------------------------------------
-- Staff: review one document
------------------------------------------------------------------------------
create function public.admin_review_document(p_document_id uuid, p_decision public.document_status, p_note text default null)
returns public.document_status
language plpgsql security definer
set search_path = ''
as $$
declare
  doc public.driver_documents;
  note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not app.has_perm('verify_documents') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'decision must be approved or rejected' using errcode = 'check_violation', hint = 'invalid_decision';
  end if;
  if p_decision = 'rejected' and note is null then
    raise exception 'a reason is required' using errcode = 'check_violation', hint = 'note_required';
  end if;

  select * into doc from public.driver_documents d where d.id = p_document_id for update;
  if not found then
    raise exception 'document not found' using errcode = 'no_data_found';
  end if;
  if doc.status = 'pending_scan' then
    raise exception 'file not scanned yet' using errcode = 'check_violation', hint = 'pending_scan';
  end if;

  update public.driver_documents
     set status = p_decision, review_note = note, reviewed_by = auth.uid(), reviewed_at = now()
   where id = doc.id;
  perform app.audit('driver_document.' || p_decision::text, 'driver_documents', doc.id::text, note,
                    jsonb_build_object('driver_id', doc.driver_id, 'doc_type', doc.doc_type, 'from', doc.status));
  return p_decision;
end;
$$;
revoke execute on function public.admin_review_document(uuid, public.document_status, text) from public, anon;
grant execute on function public.admin_review_document(uuid, public.document_status, text) to authenticated;

------------------------------------------------------------------------------
-- Staff: decide on a driver
------------------------------------------------------------------------------
/**
 * Actions and allowed transitions:
 *   approve          pending | suspended   → approved   (every checklist item ticked, every required
 *                                                       document approved and unexpired)
 *   request_changes  pending               → changes_requested (note required; the driver can edit again)
 *   reject           pending               → rejected   (note required)
 *   suspend          approved              → suspended  (note required)
 * The ticked checklist is stored with the decision.
 */
create function public.admin_review_driver(p_driver_id uuid, p_action text, p_note text default null, p_checklist jsonb default '{}'::jsonb)
returns public.driver_approval_status
language plpgsql security definer
set search_path = ''
as $$
declare
  d public.driver_profiles;
  note text := nullif(trim(coalesce(p_note, '')), '');
  next_status public.driver_approval_status;
  item text;
  missing text[] := '{}';
  t public.driver_document_type;
  doc record;
begin
  if not app.has_perm('verify_documents') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  select * into d from public.driver_profiles where user_id = p_driver_id for update;
  if not found then
    raise exception 'driver not found' using errcode = 'no_data_found';
  end if;

  next_status := case
    when p_action = 'approve' and d.approval_status in ('pending', 'suspended') then 'approved'
    when p_action = 'request_changes' and d.approval_status = 'pending' then 'changes_requested'
    when p_action = 'reject' and d.approval_status = 'pending' then 'rejected'
    when p_action = 'suspend' and d.approval_status = 'approved' then 'suspended'
  end::public.driver_approval_status;
  if next_status is null then
    raise exception 'cannot % a driver who is %', p_action, d.approval_status
      using errcode = 'check_violation', hint = 'invalid_transition';
  end if;
  if p_action <> 'approve' and note is null then
    raise exception 'a reason is required' using errcode = 'check_violation', hint = 'note_required';
  end if;

  if p_action = 'approve' then
    for item in select jsonb_array_elements_text(coalesce(app.setting('driver_approval.checklist'), '[]'::jsonb)) loop
      if coalesce((p_checklist ->> item)::boolean, false) is not true then
        missing := array_append(missing, 'check_' || item);
      end if;
    end loop;
    foreach t in array app.required_driver_documents() loop
      select dd.status, dd.expiry_date into doc
        from public.driver_documents dd
       where dd.driver_id = d.user_id and dd.doc_type = t
       order by dd.created_at desc limit 1;
      if not found or doc.status <> 'approved' or (doc.expiry_date is not null and doc.expiry_date <= current_date) then
        missing := array_append(missing, 'doc_' || t::text);
      end if;
    end loop;
    if cardinality(missing) > 0 then
      raise exception 'not ready to approve: %', array_to_string(missing, ', ')
        using errcode = 'check_violation', hint = 'not_ready', detail = array_to_string(missing, ',');
    end if;
  end if;

  update public.driver_profiles
     set approval_status = next_status,
         review_note = note,
         reviewed_by = auth.uid(),
         reviewed_at = now(),
         approval_checklist = case when p_action = 'approve' then coalesce(p_checklist, '{}'::jsonb) else approval_checklist end
   where user_id = d.user_id;

  -- The vehicle follows the driver's approval.
  if p_action = 'approve' then
    update public.vehicles set status = 'approved' where driver_id = d.user_id;
  elsif p_action = 'reject' then
    update public.vehicles set status = 'rejected' where driver_id = d.user_id;
  end if;

  perform app.audit('driver.' || p_action, 'driver_profiles', d.user_id::text, note,
                    jsonb_build_object('from', d.approval_status, 'to', next_status, 'checklist', p_checklist));
  return next_status;
end;
$$;
revoke execute on function public.admin_review_driver(uuid, text, text, jsonb) from public, anon;
grant execute on function public.admin_review_driver(uuid, text, text, jsonb) to authenticated;
