-- M3.8 Required driver documents (D-10, D-13, D-15).
-- Submitting for review now needs every required document: uploaded, not rejected, not expired.

-- PLACEHOLDER(D-15): whether the vehicle registration document is required is part of the open
-- approval-checks decision; on by default, changeable without a release.
insert into public.app_settings (key, value, is_public, decision_ref, description) values
  ('driver_docs.vehicle_registration_required', 'true', true, 'D-15', 'Drivers must upload their vehicle registration document')
on conflict (key) do nothing;

/** The document types a driver must provide, from settings. The licence is always required. */
create function app.required_driver_documents() returns public.driver_document_type[]
language sql stable security definer
set search_path = ''
as $$
  select array_remove(array[
    'driving_licence'::public.driver_document_type,
    case when coalesce((app.setting('driver_docs.health_certificate_required'))::boolean, true)
         then 'health_certificate'::public.driver_document_type end,
    case when coalesce((app.setting('driver_docs.vehicle_registration_required'))::boolean, true)
         then 'vehicle_registration'::public.driver_document_type end
  ], null)
$$;
revoke execute on function app.required_driver_documents() from public, anon;
grant execute on function app.required_driver_documents() to authenticated, service_role;

/** For the app's documents screen: which documents are required. Contains no personal data. */
create function public.driver_required_documents() returns text[]
language sql stable security definer
set search_path = ''
as $$ select app.required_driver_documents()::text[] $$;
revoke execute on function public.driver_required_documents() from public, anon;
grant execute on function public.driver_required_documents() to authenticated;

create or replace function public.driver_submit_for_review()
returns public.driver_approval_status
language plpgsql security definer
set search_path = ''
as $$
declare
  d public.driver_profiles;
  missing text[] := '{}';
  t public.driver_document_type;
  doc record;
begin
  select * into d from public.driver_profiles where user_id = auth.uid() for update;
  if not found or app.role() <> 'driver' then
    raise exception 'not a driver' using errcode = 'insufficient_privilege';
  end if;
  if d.approval_status not in ('draft', 'changes_requested') then
    raise exception 'already submitted' using errcode = 'check_violation', hint = 'already_submitted';
  end if;

  if d.licence_number is null then missing := array_append(missing, 'licence_number'); end if;
  if d.licence_expiry is null or d.licence_expiry <= current_date then missing := array_append(missing, 'licence_expiry'); end if;
  if d.driving_experience_years is null then missing := array_append(missing, 'driving_experience_years'); end if;
  if cardinality(d.familiar_regions) = 0 then missing := array_append(missing, 'familiar_regions'); end if;
  if d.emergency_contact_name is null or d.emergency_contact_phone is null then missing := array_append(missing, 'emergency_contact'); end if;
  if not exists (select 1 from public.vehicles v where v.driver_id = d.user_id) then missing := array_append(missing, 'vehicle'); end if;

  -- The newest upload of each required type counts: it must not be rejected or expired.
  foreach t in array app.required_driver_documents() loop
    select dd.status, dd.expiry_date into doc
      from public.driver_documents dd
     where dd.driver_id = d.user_id and dd.doc_type = t
     order by dd.created_at desc
     limit 1;
    if not found or doc.status = 'rejected' or (doc.expiry_date is not null and doc.expiry_date <= current_date) then
      missing := array_append(missing, 'doc_' || t::text);
    end if;
  end loop;

  if cardinality(missing) > 0 then
    raise exception 'registration incomplete: %', array_to_string(missing, ', ')
      using errcode = 'check_violation', hint = 'incomplete', detail = array_to_string(missing, ',');
  end if;

  update public.driver_profiles set approval_status = 'pending', submitted_at = now() where user_id = d.user_id;
  perform app.audit('driver.submit', 'driver_profiles', d.user_id::text, null, '{}'::jsonb);
  return 'pending';
end;
$$;
