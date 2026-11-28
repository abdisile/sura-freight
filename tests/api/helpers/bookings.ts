// Moves a fake booking through review, publishing, a bid and driver selection, the real way.
import type { TestUser } from './users';

const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

export async function bookingWithDriver(opts: {
  customer: TestUser;
  staff: TestUser; // review_shipments + manage_jobs, MFA
  driver: TestUser;
  vehicleId: string;
  priceSantim: number;
  /** Runs while the request is still "submitted" (e.g. to add a goods receipt). */
  onSubmitted?: (shipmentId: string) => Promise<void>;
}): Promise<{ shipmentId: string; reference: string; assignmentId: string }> {
  const must = <T>(r: { data: T; error: { message: string } | null }, what: string): T => {
    if (r.error) throw new Error(`${what}: ${r.error.message}`);
    return r.data;
  };
  const created = must(
    await opts.customer.client.rpc('customer_submit_shipment', {
      p: {
        goods_description: 'Fake boxes of spare parts',
        cargo_category: 'machinery_parts',
        weight_kg: 3000,
        quantity: 12,
        pickup_lat: 11.5936,
        pickup_lng: 37.3908,
        pickup_directions: 'Fake: next to the fake garage, green gate',
        handling_notes: 'Fake: keep dry',
        pickup_region: 'amhara',
        pickup_city: 'Bahir Dar',
        delivery_region: 'addis_ababa',
        delivery_city: 'Addis Ababa',
        preferred_collection_date: inDays(5),
        preferred_window: 'afternoon',
        entitlement_confirmed: true,
      },
    }),
    'submit',
  )[0] as { id: string; reference: string };
  if (opts.onSubmitted) await opts.onSubmitted(created.id);
  must(await opts.staff.client.rpc('admin_start_review', { p_shipment_id: created.id }), 'start review');
  const jobId = must(await opts.staff.client.rpc('admin_publish_job', { p_shipment_id: created.id, p: { goods_summary: '12 boxes of machinery parts' } }), 'publish');
  const bid = must(
    await opts.driver.client
      .from('bids')
      .insert({ job_post_id: jobId, vehicle_id: opts.vehicleId, price_santim: opts.priceSantim, available_from: inDays(4) })
      .select('id')
      .single(),
    'bid',
  ) as { id: string };
  const assignmentId = must(await opts.staff.client.rpc('admin_select_driver', { p_bid_id: bid.id }), 'select') as string;
  return { shipmentId: created.id, reference: created.reference, assignmentId };
}
