// M3.11: shipment requests and their files, proven through the public API.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { FAKE_PNG, finaliseUpload } from './helpers/documents';
import { anonClient, createTestUser, deleteTestUsers, serviceClient, upgradeToMfa, type TestUser } from './helpers/users';

let customer: TestUser;
let otherCustomer: TestUser;
let driver: TestUser;
let admin: TestUser;
let shipmentId: string;
let reference: string;
const uploaded: { bucket: string; path: string }[] = [];

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const request = (overrides: Record<string, unknown> = {}) => ({
  goods_description: 'Fake boxes of tiles',
  cargo_category: 'construction_materials',
  weight_kg: 1200.5,
  length_cm: 120,
  width_cm: 80,
  height_cm: 100,
  quantity: 30,
  pickup_maps_url: 'https://maps.google.com/?q=9.0100,38.7600',
  pickup_region: 'addis_ababa',
  pickup_city: 'Addis Ababa',
  pickup_directions: 'Fake: behind the fake market',
  delivery_lat: 7.0621,
  delivery_lng: 38.4764,
  delivery_region: 'sidama',
  delivery_city: 'Hawassa',
  preferred_collection_date: inDays(3),
  preferred_window: 'afternoon',
  entitlement_confirmed: true,
  ...overrides,
});

async function uploadFile(user: TestUser, bucket: string, folder: string, body: Buffer = FAKE_PNG, contentType = 'image/png') {
  const path = `${folder}/${randomUUID()}.png`;
  const { error } = await user.client.storage.from(bucket).upload(path, body, { contentType });
  if (!error) uploaded.push({ bucket, path });
  return { path, error };
}

beforeAll(async () => {
  [customer, otherCustomer, driver, admin] = await Promise.all([
    createTestUser('customer'),
    createTestUser('customer'),
    createTestUser('driver'),
    createTestUser('admin', { permissions: ['review_shipments'] }),
  ]);
  await upgradeToMfa(admin);
});

afterAll(async () => {
  for (const bucket of ['shipment-photos', 'goods-receipts']) {
    const paths = uploaded.filter((u) => u.bucket === bucket).map((u) => u.path);
    if (paths.length) await serviceClient.storage.from(bucket).remove(paths);
  }
  // Bookings keep their customer and history is append-only: fake test bookings are purged first.
  const purged = await serviceClient.rpc('purge_test_shipments', { p_customer_ids: [customer.id, otherCustomer.id] });
  if (purged.error) throw new Error(purged.error.message);
  await deleteTestUsers();
});

describe('shipment requests', () => {
  it('a customer submits a request and gets a reference', async () => {
    const { data, error } = await customer.client.rpc('customer_submit_shipment', { p: request() });
    expect(error).toBeNull();
    shipmentId = data[0].id;
    reference = data[0].reference;
    expect(reference).toMatch(/^FE-\d{4}-\d{5,}-[A-Z]$/);

    const { data: row } = await customer.client.from('shipments').select('status, weight_kg, pickup_lat, coords_missing').eq('id', shipmentId).single();
    expect(row).toEqual({ status: 'submitted', weight_kg: 1200.5, pickup_lat: 9.01, coords_missing: false });
  });

  it('the server refuses what the app would also refuse', async () => {
    const tooSoon = await customer.client.rpc('customer_submit_shipment', { p: request({ preferred_collection_date: inDays(0) }) });
    expect(tooSoon.error?.hint).toBe('date_too_soon');
    const restricted = await customer.client.rpc('customer_submit_shipment', { p: request({ cargo_category: 'live_animals' }) });
    expect(restricted.error?.hint).toBe('cargo_not_allowed');
    const badWeight = await customer.client.rpc('customer_submit_shipment', { p: request({ weight_kg: -5 }) });
    expect(badWeight.error?.code).toBe('23514');
    const badLink = await customer.client.rpc('customer_submit_shipment', { p: request({ pickup_maps_url: 'javascript:alert(1)' }) });
    expect(badLink.error?.hint).toBe('invalid_maps_url');
  });

  it('customers cannot write shipments directly or change their status', async () => {
    const insert = await customer.client.from('shipments').insert({ ...request(), reference: 'FE-0000-00000-A', customer_id: customer.id });
    expect(insert.error?.code).toBe('42501');
    const update = await customer.client.from('shipments').update({ status: 'paid' }).eq('id', shipmentId);
    expect(update.error?.code).toBe('42501');
  });

  it("a customer cannot fetch another customer's booking or files", async () => {
    expect((await otherCustomer.client.from('shipments').select('id').eq('id', shipmentId)).data).toEqual([]);
    expect((await otherCustomer.client.from('shipment_files').select('id').eq('shipment_id', shipmentId)).data).toEqual([]);
    expect((await uploadFile(otherCustomer, 'shipment-photos', shipmentId)).error).not.toBeNull();
  });

  it('a driver gets zero rows from shipments and cannot submit requests', async () => {
    expect((await driver.client.from('shipments').select('*')).data).toEqual([]);
    expect((await driver.client.rpc('customer_submit_shipment', { p: request() })).error?.code).toBe('42501');
    expect((await driver.client.from('shipment_files').select('*')).data).toEqual([]);
  });

  it('visitors see nothing', async () => {
    expect((await anonClient().from('shipments').select('id')).data).toBeNull();
    expect((await anonClient().rpc('customer_submit_shipment', { p: request() })).error).not.toBeNull();
  });

  it('the customer sees a status-only timeline of their own booking; nobody else does', async () => {
    const own = await customer.client.rpc('customer_booking_timeline', { p_shipment_id: shipmentId });
    expect(own.data?.map((e: { status: string }) => e.status)).toEqual(['submitted']);
    expect(Object.keys(own.data?.[0] ?? {}).sort()).toEqual(['at', 'status']);
    expect((await otherCustomer.client.rpc('customer_booking_timeline', { p_shipment_id: shipmentId })).data).toEqual([]);
    expect((await driver.client.rpc('customer_booking_timeline', { p_shipment_id: shipmentId })).data).toEqual([]);
    expect((await customer.client.from('shipment_status_history').select('*')).data).toEqual([]);
  });

  it('staff see all requests', async () => {
    expect((await admin.client.from('shipments').select('reference').eq('id', shipmentId)).data).toEqual([{ reference }]);
  });
});

describe('goods photos and receipts', () => {
  it('the owner uploads a photo; it is checked and recorded', async () => {
    const { path, error } = await uploadFile(customer, 'shipment-photos', shipmentId);
    expect(error).toBeNull();
    const result = await finaliseUpload(customer, { bucket: 'shipment-photos', path });
    expect(result.status).toBe(200);
    const { data } = await customer.client.from('shipment_files').select('kind, status').eq('shipment_id', shipmentId);
    expect(data).toEqual([{ kind: 'goods_photo', status: 'ready' }]);
  });

  it('a receipt goes to its own bucket; a disguised file is refused', async () => {
    const receipt = await uploadFile(customer, 'goods-receipts', shipmentId);
    expect((await finaliseUpload(customer, { bucket: 'goods-receipts', path: receipt.path })).status).toBe(200);
    const fake = await uploadFile(customer, 'goods-receipts', shipmentId, Buffer.from('<html>fake</html>'), 'image/png');
    expect((await finaliseUpload(customer, { bucket: 'goods-receipts', path: fake.path })).body.code).toBe('file_type_mismatch');
  });

  it("nobody else can open the customer's files", async () => {
    const photo = uploaded.find((u) => u.bucket === 'shipment-photos')!;
    for (const user of [otherCustomer, driver]) {
      expect((await user.client.storage.from('shipment-photos').download(photo.path)).data).toBeNull();
    }
    expect((await anonClient().storage.from('shipment-photos').download(photo.path)).data).toBeNull();
    expect((await customer.client.storage.from('shipment-photos').download(photo.path)).data).not.toBeNull();
    expect((await admin.client.storage.from('shipment-photos').download(photo.path)).data).not.toBeNull();
  });

  it('another customer cannot record files against this shipment', async () => {
    const photo = uploaded.find((u) => u.bucket === 'shipment-photos')!;
    expect((await finaliseUpload(otherCustomer, { bucket: 'shipment-photos', path: photo.path })).status).not.toBe(200);
  });
});

describe('poor connectivity (M7.6)', () => {
  it('sending the same request twice (lost answer, retry) creates one booking', async () => {
    const key = randomUUID();
    const first = await customer.client.rpc('customer_submit_shipment', { p: request({ client_key: key }) });
    expect(first.error).toBeNull();
    // The retry arrives even after the collection date stopped being valid: it still finds the booking.
    const again = await customer.client.rpc('customer_submit_shipment', { p: request({ client_key: key, preferred_collection_date: inDays(0) }) });
    expect(again.error).toBeNull();
    expect(again.data[0]).toEqual(first.data[0]);

    const { data: rows } = await serviceClient.from('shipments').select('id').eq('customer_id', customer.id).eq('client_key', key);
    expect(rows).toHaveLength(1);
    const { data: history } = await serviceClient.from('shipment_status_history').select('id').eq('shipment_id', first.data[0].id);
    expect(history).toHaveLength(1);
  });

  it('two copies arriving at the same moment still make one booking', async () => {
    const key = randomUUID();
    const results = await Promise.all([1, 2, 3].map(() => customer.client.rpc('customer_submit_shipment', { p: request({ client_key: key }) })));
    for (const r of results) expect(r.error).toBeNull();
    expect(new Set(results.map((r) => r.data[0].id)).size).toBe(1);
  });

  it("another customer's key never returns someone else's booking", async () => {
    const key = randomUUID();
    const mine = await customer.client.rpc('customer_submit_shipment', { p: request({ client_key: key }) });
    const theirs = await otherCustomer.client.rpc('customer_submit_shipment', { p: request({ client_key: key }) });
    expect(theirs.error).toBeNull();
    expect(theirs.data[0].id).not.toBe(mine.data[0].id);
    expect(theirs.data[0].reference).not.toBe(mine.data[0].reference);
  });
});
