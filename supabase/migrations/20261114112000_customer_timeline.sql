-- M3.14 Customer booking timeline (ARCHITECTURE.md §3.3): status and time only. No staff names,
-- no internal reasons. Customers cannot read shipment_status_history itself.
create function public.customer_booking_timeline(p_shipment_id uuid)
returns table (status public.booking_status, at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select h.to_status, h.at
    from public.shipment_status_history h
    join public.shipments s on s.id = h.shipment_id
   where h.shipment_id = p_shipment_id and s.customer_id = auth.uid()
   order by h.at, h.id
$$;
revoke execute on function public.customer_booking_timeline(uuid) from public, anon;
grant execute on function public.customer_booking_timeline(uuid) to authenticated;
