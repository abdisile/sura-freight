-- Live updates (Supabase Realtime), the booking state machine function (M4.1), in-app notifications
-- (M4.9) and the expired-documents rule for approved drivers (D-13).

------------------------------------------------------------------------------
-- Realtime: tables whose changes are pushed to signed-in clients.
-- Realtime checks the same Row Level Security as the API before sending a change, so a client only
-- hears about rows it may read. The apps use a change only as a signal and re-read the data
-- through the normal (RLS-protected) API.
------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;

/** Adds tables to the Realtime publication (skips ones already in it). Used by migrations only. */
create function app.publish_realtime(variadic p_tables text[]) returns void
language plpgsql
set search_path = ''
as $$
declare
  t text;
begin
  foreach t in array p_tables loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
revoke execute on function app.publish_realtime(text[]) from public, anon, authenticated;

select app.publish_realtime('driver_profiles', 'vehicles', 'driver_documents', 'shipments', 'shipment_files');

------------------------------------------------------------------------------
-- Notifications (M4.9). Payloads hold only a booking reference, a job code or a status name:
-- never names, phone numbers, places or documents (CLAUDE.md).
------------------------------------------------------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  type       text not null check (type ~ '^[a-z_.]+$'),
  i18n_key   text not null check (i18n_key ~ '^[a-zA-Z0-9_.]+$'),
  params     jsonb not null default '{}'::jsonb check (jsonb_typeof(params) = 'object'),
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_mark_read_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

/** Writes one notification. Refuses any parameter other than reference, job_code or status. */
create function app.notify(p_user_id uuid, p_type text, p_key text, p_params jsonb default '{}'::jsonb) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select 1 from jsonb_object_keys(coalesce(p_params, '{}'::jsonb)) k where k not in ('reference', 'job_code', 'status')) then
    raise exception 'notification parameters may only be reference, job_code or status' using errcode = 'check_violation';
  end if;
  insert into public.notifications (user_id, type, i18n_key, params) values (p_user_id, p_type, p_key, coalesce(p_params, '{}'::jsonb));
end;
$$;
revoke execute on function app.notify(uuid, text, text, jsonb) from public, anon, authenticated;

select app.publish_realtime('notifications');

------------------------------------------------------------------------------
-- Booking state machine (ARCHITECTURE.md §4, M4.1). Every status change after "submitted" goes
-- through here: it locks the booking, checks allowed_transitions (from, to, actor, permission),
-- updates the status and writes history, audit and a notification for the customer.
-- Called only from other security definer functions (the RPCs), never directly by clients.
------------------------------------------------------------------------------
create function app.transition_shipment(p_shipment_id uuid, p_to public.booking_status, p_reason text default null)
returns public.shipments
language plpgsql security definer
set search_path = ''
as $$
declare
  s public.shipments;
  v_from public.booking_status;
  v_actor public.app_role := app.role();
begin
  select * into s from public.shipments where id = p_shipment_id for update;
  if not found then
    raise exception 'shipment not found' using errcode = 'no_data_found';
  end if;
  v_from := s.status;

  if not exists (
    select 1 from public.allowed_transitions t
     where t.from_status = v_from and t.to_status = p_to and t.actor = v_actor
       and (v_actor <> 'admin' or app.is_admin())
       and (t.permission is null or app.has_perm(t.permission))
  ) then
    raise exception 'cannot move % from % to % as %', s.reference, v_from, p_to, coalesce(v_actor::text, 'nobody')
      using errcode = 'check_violation', hint = 'invalid_transition';
  end if;
  if v_actor = 'customer' and s.customer_id is distinct from auth.uid() then
    raise exception 'not your booking' using errcode = 'insufficient_privilege';
  end if;

  update public.shipments set status = p_to, updated_at = now() where id = s.id returning * into s;
  insert into public.shipment_status_history (shipment_id, from_status, to_status, actor_id, actor_role, reason)
  values (s.id, v_from, p_to, auth.uid(), v_actor, p_reason);
  perform app.audit('shipment.transition', 'shipments', s.id::text, p_reason,
                    jsonb_build_object('reference', s.reference, 'from', v_from, 'to', p_to));
  perform app.notify(s.customer_id, 'shipment.status', 'notify.shipmentStatus',
                     jsonb_build_object('reference', s.reference, 'status', p_to));
  return s;
end;
$$;
revoke execute on function app.transition_shipment(uuid, public.booking_status, text) from public, anon, authenticated;

------------------------------------------------------------------------------
-- Staff: start reviewing a request, and keep an internal note (M4.2). D-21 ("changes requested")
-- is not approved, so staff can only add a note while the request stays under review.
------------------------------------------------------------------------------
create function public.admin_start_review(p_shipment_id uuid) returns public.booking_status
language plpgsql security definer
set search_path = ''
as $$
begin
  if not app.has_perm('review_shipments') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  return (app.transition_shipment(p_shipment_id, 'under_review', 'review started')).status;
end;
$$;
revoke execute on function public.admin_start_review(uuid) from public, anon;
grant execute on function public.admin_start_review(uuid) to authenticated;

create function public.admin_set_shipment_note(p_shipment_id uuid, p_note text) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not app.has_perm('review_shipments') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then
    raise exception 'note too long' using errcode = 'check_violation', hint = 'too_long';
  end if;
  update public.shipments set admin_note = nullif(trim(p_note), ''), updated_at = now() where id = p_shipment_id;
  if not found then
    raise exception 'shipment not found' using errcode = 'no_data_found';
  end if;
  perform app.audit('shipment.note', 'shipments', p_shipment_id::text, null, '{}'::jsonb);
end;
$$;
revoke execute on function public.admin_set_shipment_note(uuid, text) from public, anon;
grant execute on function public.admin_set_shipment_note(uuid, text) to authenticated;

------------------------------------------------------------------------------
-- D-13: an approved driver whose licence or a required document has expired cannot see jobs or
-- bid until a new document is approved (driver_docs.block_bidding_on_expiry).
------------------------------------------------------------------------------
create function app.driver_is_approved(p_driver_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
      select 1 from public.driver_profiles d
      join public.profiles p on p.id = d.user_id
     where d.user_id = p_driver_id and p.role = 'driver' and d.approval_status = 'approved'
  )
  and (
    coalesce((app.setting('driver_docs.block_bidding_on_expiry'))::boolean, true) = false
    or (
      coalesce((select d.licence_expiry > current_date from public.driver_profiles d where d.user_id = p_driver_id), false)
      and not exists (
        select 1 from unnest(app.required_driver_documents()) as t(doc_type)
         where not exists (
           select 1 from public.driver_documents dd
            where dd.driver_id = p_driver_id and dd.doc_type = t.doc_type and dd.status = 'approved'
              and (dd.expiry_date is null or dd.expiry_date > current_date)
         )
      )
    )
  )
$$;
revoke execute on function app.driver_is_approved(uuid) from public, anon, authenticated;

create or replace function app.is_approved_driver() returns boolean
language sql stable security definer
set search_path = ''
as $$ select app.driver_is_approved(auth.uid()) $$;
