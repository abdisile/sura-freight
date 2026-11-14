-- Test cleanup for shipments. Status history is append-only, and a booking keeps its customer
-- (on delete restrict), so fake test bookings could never be removed. This function removes
-- bookings ONLY of fake test accounts (emails ending in @example.test) and is callable only by
-- the service role (test scripts). Real bookings can never be deleted through it.

create function app.forbid_history_change() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and current_setting('app.purging_test_data', true) = 'on' then
    return old;
  end if;
  raise exception '% is append-only', tg_table_name using errcode = 'insufficient_privilege';
end;
$$;

drop trigger shipment_status_history_append_only on public.shipment_status_history;
create trigger shipment_status_history_append_only before update or delete on public.shipment_status_history
  for each row execute function app.forbid_history_change();

create function public.purge_test_shipments(p_customer_ids uuid[]) returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  removed int;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from auth.users u where u.id = any (p_customer_ids) and u.email not like '%@example.test') then
    raise exception 'only fake test accounts can be purged' using errcode = 'insufficient_privilege';
  end if;
  perform set_config('app.purging_test_data', 'on', true);
  delete from public.shipments s where s.customer_id = any (p_customer_ids);
  get diagnostics removed = row_count;
  perform set_config('app.purging_test_data', 'off', true);
  return removed;
end;
$$;
revoke execute on function public.purge_test_shipments(uuid[]) from public, anon, authenticated;
grant execute on function public.purge_test_shipments(uuid[]) to service_role;
