-- Fix for 20261114080908: `text[] || 'literal'` is read as an array literal; use array_append.
create or replace function public.driver_submit_for_review()
returns public.driver_approval_status
language plpgsql security definer
set search_path = ''
as $$
declare
  d public.driver_profiles;
  missing text[] := '{}';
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
  -- Required documents (licence, health certificate) are added to this check in task 3.8.

  if cardinality(missing) > 0 then
    raise exception 'registration incomplete: %', array_to_string(missing, ', ')
      using errcode = 'check_violation', hint = 'incomplete', detail = array_to_string(missing, ',');
  end if;

  update public.driver_profiles set approval_status = 'pending', submitted_at = now() where user_id = d.user_id;
  perform app.audit('driver.submit', 'driver_profiles', d.user_id::text, null, '{}'::jsonb);
  return 'pending';
end;
$$;

