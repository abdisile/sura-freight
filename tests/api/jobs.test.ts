// M4.10: jobs, bids, driver selection and notifications, proven through the public API (AT1, AT2).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { makeApprovedDriver } from './helpers/drivers';
import { createTestUser, deleteTestUsers, serviceClient, upgradeToMfa, type TestUser } from './helpers/users';

let customer: TestUser;
let staff: TestUser; // every permission, MFA
let reviewerOnly: TestUser; // review_shipments only, MFA
let lorryA: TestUser;
let lorryB: TestUser;
let vanDriver: TestUser;
let pendingDriver: TestUser;
const vehicles: Record<string, string> = {};
const paths: string[] = [];
let shipmentId: string;
let reference: string;
let jobId: string;
let bidA: string;

const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const FORBIDDEN = /customer|phone|name|maps|direction|address|photo|receipt|^lat$|^lng$|_lat$|_lng$/;

beforeAll(async () => {
  [customer, staff, reviewerOnly, lorryA, lorryB, vanDriver, pendingDriver] = await Promise.all([
    createTestUser('customer'),
    createTestUser('admin', { permissions: ['review_shipments', 'manage_jobs', 'verify_documents'] }),
    createTestUser('admin', { permissions: ['review_shipments'] }),
    createTestUser('driver'),
    createTestUser('driver'),
    createTestUser('driver'),
    createTestUser('driver'),
  ]);
  await Promise.all([upgradeToMfa(staff), upgradeToMfa(reviewerOnly)]);

  for (const [name, driver, vehicle] of [
    ['lorryA', lorryA, { category_code: 'lorry', capacity_kg: 20000 }],
    ['lorryB', lorryB, { category_code: 'lorry', capacity_kg: 15000 }],
    ['van', vanDriver, { category_code: 'small_van', capacity_kg: 1500 }],
  ] as const) {
    const made = await makeApprovedDriver(driver, staff, vehicle);
    vehicles[name] = made.vehicleId;
    paths.push(...made.paths);
  }

  const created = await customer.client.rpc('customer_submit_shipment', {
    p: {
      goods_description: 'Fake 50 sacks of coffee',
      cargo_category: 'agricultural_produce',
      weight_kg: 5000,
      quantity: 50,
      pickup_lat: 7.6773,
      pickup_lng: 36.8344,
      pickup_directions: 'Fake: behind the fake warehouse',
      pickup_region: 'oromia',
      pickup_city: 'Jimma',
      delivery_region: 'addis_ababa',
      delivery_city: 'Addis Ababa',
      preferred_collection_date: inDays(4),
      preferred_window: 'morning',
      entitlement_confirmed: true,
    },
  });
  if (created.error) throw new Error(created.error.message);
  shipmentId = created.data[0].id;
  reference = created.data[0].reference;
}, 180_000);

afterAll(async () => {
  if (paths.length) await serviceClient.storage.from('driver-documents').remove(paths);
  await serviceClient.rpc('purge_test_shipments', { p_customer_ids: [customer.id] });
  await deleteTestUsers();
});

describe('review and publish', () => {
  it('staff start the review; a reviewer without manage_jobs cannot publish', async () => {
    expect((await customer.client.rpc('admin_start_review', { p_shipment_id: shipmentId })).error?.code).toBe('42501');
    expect((await staff.client.rpc('admin_start_review', { p_shipment_id: shipmentId })).data).toBe('under_review');
    const denied = await reviewerOnly.client.rpc('admin_publish_job', { p_shipment_id: shipmentId, p: { goods_summary: 'Fake sacks' } });
    expect(denied.error?.code).toBe('42501');
  });

  it('publishing copies only area-level details into a job', async () => {
    const { data, error } = await staff.client.rpc('admin_publish_job', {
      p_shipment_id: shipmentId,
      p: { goods_summary: '50 sacks of agricultural produce', required_vehicle_category: 'lorry', approx_distance_km: 350 },
    });
    expect(error).toBeNull();
    jobId = data;
    const { data: job } = await staff.client.from('job_posts').select('*').eq('id', jobId).single();
    expect(job).toMatchObject({ pickup_city: 'Jimma', delivery_city: 'Addis Ababa', weight_kg: 5000, status: 'open' });
    for (const column of Object.keys(job!)) expect(column).not.toMatch(FORBIDDEN);
    expect(JSON.stringify(job)).not.toContain('behind the fake warehouse');
    expect((await customer.client.from('shipments').select('status').eq('id', shipmentId).single()).data?.status).toBe('bidding_open');
  });
});

describe('who sees jobs (AT1, AT2, D-22)', () => {
  it('a customer gets zero rows from job_posts, bids and assignments', async () => {
    for (const table of ['job_posts', 'bids', 'assignments']) {
      expect((await customer.client.from(table).select('*')).data).toEqual([]);
    }
  });

  // Checks scoped to this test's job, so real jobs open in the same project don't break them; "sees no
  // jobs at all" (pending driver, expired licence) stays board-wide because that is the security rule.
  it('an approved driver with a fitting lorry sees the job; a small van does not; a pending driver sees nothing', async () => {
    expect((await lorryA.client.from('job_posts').select('id').eq('id', jobId)).data).toEqual([{ id: jobId }]);
    expect((await vanDriver.client.from('job_posts').select('id').eq('id', jobId)).data).toEqual([]);
    expect((await pendingDriver.client.from('job_posts').select('id')).data).toEqual([]);
  });

  it('drivers never get the shipments table', async () => {
    expect((await lorryA.client.from('shipments').select('*')).data).toEqual([]);
  });
});

describe('bids (AT2)', () => {
  it('an approved driver bids with their own vehicle; price is stored in santim', async () => {
    const { data, error } = await lorryA.client
      .from('bids')
      .insert({ job_post_id: jobId, vehicle_id: vehicles.lorryA, price_santim: 1_850_000, available_from: inDays(3) })
      .select('id, status, price_santim')
      .single();
    expect(error).toBeNull();
    expect(data).toMatchObject({ status: 'submitted', price_santim: 1_850_000 });
    bidA = data!.id;
  });

  it('cannot bid twice, with another driver’s vehicle, or as an unapproved driver', async () => {
    const twice = await lorryA.client.from('bids').insert({ job_post_id: jobId, vehicle_id: vehicles.lorryA, price_santim: 1, available_from: inDays(3) });
    expect(twice.error).not.toBeNull();
    const stolen = await lorryB.client.from('bids').insert({ job_post_id: jobId, vehicle_id: vehicles.lorryA, price_santim: 1, available_from: inDays(3) });
    expect(stolen.error?.code).toBe('42501');
    const pending = await pendingDriver.client.from('bids').insert({ job_post_id: jobId, vehicle_id: vehicles.lorryA, price_santim: 1, available_from: inDays(3) });
    expect(pending.error?.code).toBe('42501');
    const van = await vanDriver.client.from('bids').insert({ job_post_id: jobId, vehicle_id: vehicles.van, price_santim: 1, available_from: inDays(3) });
    expect(van.error?.code).toBe('42501');
  });

  it('a driver cannot set the status, choose another driver id, or withdraw (D-25 off)', async () => {
    const status = await lorryA.client.from('bids').update({ status: 'selected' }).eq('id', bidA);
    expect(status.error?.code).toBe('42501');
    const impersonate = await lorryB.client
      .from('bids')
      .insert({ job_post_id: jobId, driver_id: lorryA.id, vehicle_id: vehicles.lorryB, price_santim: 1, available_from: inDays(3) });
    expect(impersonate.error?.code).toBe('42501');
    expect((await lorryA.client.rpc('driver_withdraw_bid', { p_bid_id: bidA })).error?.hint).toBe('withdraw_disabled');
  });

  it('an expired licence hides jobs and blocks bidding (D-13)', async () => {
    await serviceClient.from('driver_profiles').update({ licence_expiry: inDays(-1) }).eq('user_id', lorryB.id);
    expect((await lorryB.client.from('job_posts').select('id')).data).toEqual([]);
    const blocked = await lorryB.client.from('bids').insert({ job_post_id: jobId, vehicle_id: vehicles.lorryB, price_santim: 1, available_from: inDays(3) });
    expect(blocked.error?.code).toBe('42501');
    await serviceClient.from('driver_profiles').update({ licence_expiry: '2031-01-01' }).eq('user_id', lorryB.id);
    expect((await lorryB.client.from('job_posts').select('id').eq('id', jobId)).data).toEqual([{ id: jobId }]);
  });

  it('after the deadline the job disappears from the board and bids are refused', async () => {
    await serviceClient.from('job_posts').update({ bid_deadline: new Date(Date.now() - 60_000).toISOString() }).eq('id', jobId);
    expect((await lorryB.client.from('job_posts').select('id').eq('id', jobId)).data).toEqual([]);
    const late = await lorryB.client.from('bids').insert({ job_post_id: jobId, vehicle_id: vehicles.lorryB, price_santim: 1, available_from: inDays(3) });
    expect(late.error?.code).toBe('42501');
    // Driver A bid before the deadline and still sees the job.
    expect((await lorryA.client.from('job_posts').select('id').eq('id', jobId)).data).toEqual([{ id: jobId }]);
    await serviceClient.from('job_posts').update({ bid_deadline: new Date(Date.now() + 86_400_000).toISOString() }).eq('id', jobId);
  });

  it('driver B bids too, and cannot read driver A’s bid; staff read both', async () => {
    const b = await lorryB.client
      .from('bids')
      .insert({ job_post_id: jobId, vehicle_id: vehicles.lorryB, price_santim: 1_700_000, available_from: inDays(4) });
    expect(b.error).toBeNull();
    expect((await lorryB.client.from('bids').select('id').eq('id', bidA)).data).toEqual([]);
    expect((await lorryB.client.from('bids').select('driver_id')).data).toEqual([{ driver_id: lorryB.id }]);
    expect((await staff.client.from('bids').select('id').eq('job_post_id', jobId)).data).toHaveLength(2);
  });

});

describe('selecting a driver', () => {
  it('staff select driver A: assignment created, others not selected, job awarded, booking moves on', async () => {
    expect((await reviewerOnly.client.rpc('admin_select_driver', { p_bid_id: bidA })).error?.code).toBe('42501');
    const { data: assignmentId, error } = await staff.client.rpc('admin_select_driver', { p_bid_id: bidA });
    expect(error).toBeNull();

    expect((await lorryA.client.from('bids').select('status').eq('id', bidA).single()).data?.status).toBe('selected');
    expect((await lorryB.client.from('bids').select('status').single()).data?.status).toBe('not_selected');
    expect((await staff.client.from('job_posts').select('status').eq('id', jobId).single()).data?.status).toBe('awarded');
    expect((await customer.client.from('shipments').select('status').eq('id', shipmentId).single()).data?.status).toBe('driver_selected');

    expect((await lorryA.client.from('assignments').select('id, agreed_driver_price_santim').single()).data).toEqual({
      id: assignmentId,
      agreed_driver_price_santim: 1_850_000,
    });
    expect((await lorryB.client.from('assignments').select('id')).data).toEqual([]);
    expect((await customer.client.from('assignments').select('id')).data).toEqual([]);
    expect((await staff.client.rpc('admin_select_driver', { p_bid_id: bidA })).error?.hint).toBe('bid_not_available');
  });

  it('drivers keep seeing jobs they bid on, but the job is closed to new bids', async () => {
    expect((await lorryB.client.from('job_posts').select('status').eq('id', jobId).single()).data?.status).toBe('awarded');
    expect((await vanDriver.client.from('job_posts').select('id').eq('id', jobId)).data).toEqual([]);
  });

  it('the customer timeline shows each step; notifications carry no personal data', async () => {
    const timeline = await customer.client.rpc('customer_booking_timeline', { p_shipment_id: shipmentId });
    expect(timeline.data?.map((e: { status: string }) => e.status)).toEqual(['submitted', 'under_review', 'bidding_open', 'driver_selected']);

    const mine = await customer.client.from('notifications').select('i18n_key, params');
    expect(mine.data).toContainEqual({ i18n_key: 'notify.shipmentStatus', params: { reference, status: 'driver_selected' } });
    const a = await lorryA.client.from('notifications').select('i18n_key, params');
    expect(a.data?.map((n) => n.i18n_key)).toContain('notify.bidSelected');
    const b = await lorryB.client.from('notifications').select('i18n_key');
    expect(b.data?.map((n) => n.i18n_key)).toContain('notify.bidNotSelected');
    for (const n of [...(mine.data ?? []), ...(a.data ?? [])]) {
      for (const key of Object.keys(n.params)) expect(['reference', 'job_code', 'status']).toContain(key);
    }
  });

  it('users only read and mark their own notifications', async () => {
    const { data } = await lorryA.client.from('notifications').select('id').limit(1).single();
    expect((await lorryB.client.from('notifications').select('id').eq('id', data!.id)).data).toEqual([]);
    expect((await lorryA.client.from('notifications').update({ i18n_key: 'x' }).eq('id', data!.id)).error?.code).toBe('42501');
    const read = await lorryA.client.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', data!.id).select('read_at');
    expect(read.data?.[0].read_at).not.toBeNull();
  });
});
