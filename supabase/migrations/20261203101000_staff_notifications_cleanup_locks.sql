-------------------------------------------------------------------------------
-- Clean-up triggers from 20261203100000 without lock waits: when two related accounts are deleted at
-- the same time (e.g. a staff member and the driver they reviewed), both deletions reach the same
-- notification rows and could deadlock. Rows already locked are being deleted by the other
-- transaction (as its own or its subject's notifications), so they are skipped here.
-------------------------------------------------------------------------------
create or replace function app.forget_shipment_notifications() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.notifications n
  where n.id in (
    select x.id from public.notifications x
    where (x.subject_type = 'shipment' and x.subject_id = old.id) or x.params ->> 'reference' = old.reference
    for update skip locked
  );
  return null;
end;
$$;

create or replace function app.forget_job_notifications() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.notifications n
  where n.id in (select x.id from public.notifications x where x.params ->> 'job_code' = old.job_code for update skip locked);
  return null;
end;
$$;

create or replace function app.forget_driver_notifications() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.notifications n
  where n.id in (select x.id from public.notifications x where x.subject_type = 'driver' and x.subject_id = old.id for update skip locked);
  return null;
end;
$$;

revoke execute on function app.forget_shipment_notifications() from public, anon, authenticated;
revoke execute on function app.forget_job_notifications() from public, anon, authenticated;
revoke execute on function app.forget_driver_notifications() from public, anon, authenticated;
