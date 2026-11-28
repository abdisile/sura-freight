-- Live updates for drivers about their own assignment. A driver cannot read booking_finance or the
-- shipment (staff/customer only), so changes there never reach them through Realtime. Instead,
-- touching the driver's own assignment row sends them a signal; the app then re-reads only the
-- driver's own amounts through driver_assignment_money(). No staff-only data travels.

alter table public.assignments add column updated_at timestamptz not null default now();

create function app.touch_assignment_for_finance() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.assignments set updated_at = now() where id = new.assignment_id;
  return null;
end;
$$;

create trigger booking_finance_touches_assignment
  after insert or update on public.booking_finance
  for each row execute function app.touch_assignment_for_finance();

create function app.touch_assignment_for_status() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.assignments set updated_at = now() where shipment_id = new.id and status = 'active';
  return null;
end;
$$;

create trigger shipment_status_touches_assignment
  after update of status on public.shipments
  for each row when (old.status is distinct from new.status)
  execute function app.touch_assignment_for_status();
