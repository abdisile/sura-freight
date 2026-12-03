-------------------------------------------------------------------------------
-- Staff notifications (your request, 2026-12-03): staff hear about work waiting for them, e.g. "the
-- customer paid for FE-…, check the payment proof". Each goes only to staff who hold the permission
-- for that step (staff_permissions), never to the person who just acted.
--
-- A notification may now say what it is about (subject_type + subject_id: an id only, for links and
-- clean-up; never names, places, phone numbers or documents). When that booking, job or driver is
-- deleted (in practice only fake test data), its notifications go too, so test runs against the dev
-- project leave nothing behind in real accounts.
-------------------------------------------------------------------------------

alter table public.notifications
  add column subject_type text check (subject_type in ('shipment', 'driver')),
  add column subject_id uuid,
  add constraint notifications_subject_pair check ((subject_type is null) = (subject_id is null));
comment on column public.notifications.subject_id is
  'What the notification is about, for links and clean-up: an id only, never names, places, phone numbers or documents.';
create index notifications_subject_idx on public.notifications (subject_type, subject_id) where subject_id is not null;

-------------------------------------------------------------------------------
-- Sends one notification to every staff member holding p_permission, except the current user.
-- Called only from the triggers below (security definer, not callable by clients).
-------------------------------------------------------------------------------
create function app.notify_staff(
  p_permission public.staff_permission,
  p_type text,
  p_key text,
  p_params jsonb,
  p_subject_type text,
  p_subject_id uuid
) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select 1 from jsonb_object_keys(coalesce(p_params, '{}'::jsonb)) k where k not in ('reference', 'job_code', 'status')) then
    raise exception 'notification parameters may only be reference, job_code or status' using errcode = 'check_violation';
  end if;
  insert into public.notifications (user_id, type, i18n_key, params, subject_type, subject_id)
  select p.id, p_type, p_key, coalesce(p_params, '{}'::jsonb), p_subject_type, p_subject_id
  from public.profiles p
  join public.staff_permissions sp on sp.user_id = p.id and sp.permission = p_permission
  where p.role = 'admin'
    and p.id is distinct from auth.uid();
end;
$$;
revoke execute on function app.notify_staff(public.staff_permission, text, text, jsonb, text, uuid) from public, anon, authenticated;

-------------------------------------------------------------------------------
-- Bookings: when a booking reaches a step that staff must act on, tell the staff who can act
-- (allowed_transitions: the next admin step from that status and its permission).
-------------------------------------------------------------------------------
create function app.shipment_staff_alert() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  perm public.staff_permission;
  msg text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return null;
  end if;
  case new.status::text
    when 'submitted' then perm := 'review_shipments'; msg := 'notify.staff.requestSubmitted';
    when 'under_review' then perm := 'manage_jobs'; msg := 'notify.staff.readyToPublish';
    when 'driver_selected' then perm := 'manage_jobs'; msg := 'notify.staff.quoteToSend';
    when 'payment_review' then perm := 'verify_payments'; msg := 'notify.staff.paymentToVerify';
    when 'paid' then perm := 'record_payouts'; msg := 'notify.staff.advanceToPay';
    when 'delivery_review' then perm := 'review_shipments'; msg := 'notify.staff.deliveryToConfirm';
    when 'delivered' then perm := 'record_payouts'; msg := 'notify.staff.balanceToPay';
    else return null;
  end case;
  perform app.notify_staff(perm, 'staff.shipment', msg, jsonb_build_object('reference', new.reference), 'shipment', new.id);
  return null;
end;
$$;
revoke execute on function app.shipment_staff_alert() from public, anon, authenticated;
create trigger shipments_staff_alert
  after insert or update of status on public.shipments
  for each row execute function app.shipment_staff_alert();

-- A new bid: the staff who choose drivers can compare it.
create function app.bid_staff_alert() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  j record;
begin
  select jp.job_code, s.id as shipment_id, s.reference into j
  from public.job_posts jp join public.shipments s on s.id = jp.shipment_id
  where jp.id = new.job_post_id;
  if found then
    perform app.notify_staff('manage_jobs', 'staff.bid', 'notify.staff.newBid',
      jsonb_build_object('job_code', j.job_code, 'reference', j.reference), 'shipment', j.shipment_id);
  end if;
  return null;
end;
$$;
revoke execute on function app.bid_staff_alert() from public, anon, authenticated;
create trigger bids_staff_alert
  after insert on public.bids
  for each row execute function app.bid_staff_alert();

-- A driver sends their registration for review.
create function app.driver_staff_alert() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.approval_status = 'pending' and old.approval_status is distinct from 'pending' then
    perform app.notify_staff('verify_documents', 'staff.driver', 'notify.staff.driverToReview', '{}'::jsonb, 'driver', new.user_id);
  end if;
  return null;
end;
$$;
revoke execute on function app.driver_staff_alert() from public, anon, authenticated;
create trigger driver_profiles_staff_alert
  after update of approval_status on public.driver_profiles
  for each row execute function app.driver_staff_alert();

-- An approved driver uploads a new document (e.g. a renewed licence): it needs checking. Before
-- approval the registration as a whole is reviewed, so single uploads are not announced.
create function app.document_staff_alert() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.status = 'pending_review'
     and exists (select 1 from public.driver_profiles dp where dp.user_id = new.driver_id and dp.approval_status = 'approved') then
    perform app.notify_staff('verify_documents', 'staff.document', 'notify.staff.documentToReview', '{}'::jsonb, 'driver', new.driver_id);
  end if;
  return null;
end;
$$;
revoke execute on function app.document_staff_alert() from public, anon, authenticated;
create trigger driver_documents_staff_alert
  after insert on public.driver_documents
  for each row execute function app.document_staff_alert();

-------------------------------------------------------------------------------
-- Clean-up: notifications about a deleted booking, job or driver go with it.
-------------------------------------------------------------------------------
create function app.forget_shipment_notifications() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.notifications n
  where (n.subject_type = 'shipment' and n.subject_id = old.id)
     or n.params ->> 'reference' = old.reference;
  return null;
end;
$$;
revoke execute on function app.forget_shipment_notifications() from public, anon, authenticated;
create trigger shipments_forget_notifications
  after delete on public.shipments
  for each row execute function app.forget_shipment_notifications();

create function app.forget_job_notifications() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.notifications n where n.params ->> 'job_code' = old.job_code;
  return null;
end;
$$;
revoke execute on function app.forget_job_notifications() from public, anon, authenticated;
create trigger job_posts_forget_notifications
  after delete on public.job_posts
  for each row execute function app.forget_job_notifications();

create function app.forget_driver_notifications() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.notifications n where n.subject_type = 'driver' and n.subject_id = old.id;
  return null;
end;
$$;
revoke execute on function app.forget_driver_notifications() from public, anon, authenticated;
create trigger profiles_forget_notifications
  after delete on public.profiles
  for each row execute function app.forget_driver_notifications();
