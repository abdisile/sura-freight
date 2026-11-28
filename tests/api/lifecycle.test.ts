// M6.10: one booking from submitted to settled through the public API, as each role (AT2–AT5).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bookingWithDriver } from './helpers/bookings';
import { FAKE_PNG, finaliseUpload } from './helpers/documents';
import { makeApprovedDriver } from './helpers/drivers';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './helpers/env';
import { createTestUser, deleteTestUsers, serviceClient, upgradeToMfa, type TestUser } from './helpers/users';

let customer: TestUser;
let otherCustomer: TestUser;
let staff: TestUser;
let driver: TestUser;
let otherDriver: TestUser;
let booking: { shipmentId: string; reference: string; assignmentId: string };
let receiptFileId: string;
const files: { bucket: string; path: string }[] = [];

const today = () => new Date().toISOString().slice(0, 10);
const status = async () => (await customer.client.from('shipments').select('status').eq('id', booking.shipmentId).single()).data?.status;
const details = (user: TestUser) => user.client.rpc('driver_assignment_details', { p_assignment_id: booking.assignmentId });
const position = (user: TestUser, minutesAgo = 0, lat = 11.6, lng = 37.4) =>
  user.client.from('location_updates').insert({
    assignment_id: booking.assignmentId,
    shipment_id: booking.shipmentId,
    lat,
    lng,
    accuracy_m: 12,
    recorded_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  });
const latest = (user: TestUser) => user.client.rpc('shipment_latest_location', { p_shipment_id: booking.shipmentId });

async function upload(user: TestUser, bucket: string, folder: string) {
  const path = `${folder}/${randomUUID()}.png`;
  const { error } = await user.client.storage.from(bucket).upload(path, FAKE_PNG, { contentType: 'image/png' });
  if (error) throw new Error(`upload ${bucket}: ${error.message}`);
  files.push({ bucket, path });
  return path;
}

async function fileLink(user: TestUser, fileId: string) {
  const token = (await user.client.auth.getSession()).data.session?.access_token;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/document-url`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fileId, purpose: 'collection' }),
  });
  return res.status;
}

beforeAll(async () => {
  [customer, otherCustomer, staff, driver, otherDriver] = await Promise.all([
    createTestUser('customer', { fullName: 'Fake Customer Selam' }),
    createTestUser('customer'),
    createTestUser('admin', { permissions: ['review_shipments', 'manage_jobs', 'verify_documents', 'verify_payments', 'record_payouts'] }),
    createTestUser('driver'),
    createTestUser('driver'),
  ]);
  await upgradeToMfa(staff);
  const made = await makeApprovedDriver(driver, staff, { category_code: 'medium_truck', capacity_kg: 8000 });
  const other = await makeApprovedDriver(otherDriver, staff, { category_code: 'medium_truck', capacity_kg: 8000 });
  files.push(...[...made.paths, ...other.paths].map((path) => ({ bucket: 'driver-documents', path })));
  booking = await bookingWithDriver({
    customer, staff, driver, vehicleId: made.vehicleId, priceSantim: 1_000_000,
    onSubmitted: async (shipmentId) => {
      const path = await upload(customer, 'goods-receipts', shipmentId);
      const r = await finaliseUpload(customer, { bucket: 'goods-receipts', path });
      receiptFileId = r.body.id!;
    },
  });
}, 240_000);

afterAll(async () => {
  for (const bucket of [...new Set(files.map((f) => f.bucket))]) {
    await serviceClient.storage.from(bucket).remove(files.filter((f) => f.bucket === bucket).map((f) => f.path));
  }
  await serviceClient.rpc('purge_test_shipments', { p_customer_ids: [customer.id, otherCustomer.id] });
  await deleteTestUsers();
});

describe('before payment (AT2, AT4)', () => {
  it('the assigned driver sees area-level details only; another driver sees nothing; never customer contact', async () => {
    const { data, error } = await details(driver);
    expect(error).toBeNull();
    expect(data.released).toBe(false);
    expect(data.pickup).toEqual({ region: 'amhara', city: 'Bahir Dar' });
    expect(data.receipts).toEqual([]);
    expect(data.handling_notes).toBeNull();
    expect((await details(otherDriver)).error?.code).toBe('42501');
    expect(await fileLink(driver, receiptFileId)).toBe(403);
    const phone = (await serviceClient.from('profiles').select('phone').eq('id', customer.id).single()).data?.phone;
    expect(JSON.stringify(data)).not.toContain('Selam');
    expect(JSON.stringify(data)).not.toContain(phone);
  });

  it('collection is refused before payment is verified and the advance recorded', async () => {
    expect((await driver.client.rpc('driver_confirm_collection', { p_assignment_id: booking.assignmentId })).error?.hint).toBe('not_paid');
  });

  it('the customer pays (quote, accept, proof, verification)', async () => {
    const quote = await staff.client.rpc('admin_send_quote', { p_shipment_id: booking.shipmentId, p_fee_santim: 150_000, p_advance_santim: 300_000 });
    expect((await customer.client.rpc('customer_accept_quote', { p_quote_id: quote.data })).error).toBeNull();
    const path = await upload(customer, 'payment-proofs', booking.shipmentId);
    const proof = await finaliseUpload(customer, { bucket: 'payment-proofs', path });
    const payment = await customer.client.rpc('customer_submit_payment', {
      p_shipment_id: booking.shipmentId,
      p: { method: 'bank_transfer', transaction_ref: `FT-LIFE-${randomUUID().slice(0, 6)}`, amount_santim: 1_150_000, paid_on: today(), proof_id: proof.body.id, idempotency_key: 'life-1' },
    });
    const verified = await staff.client.rpc('admin_verify_payment', {
      p_payment_id: payment.data, p_decision: 'verify', p_amount_received_santim: 1_150_000, p_reason: null, p_note: null, p_idempotency_key: 'life-verify',
    });
    expect(verified.data).toBe('verified');
  });
});

describe('after payment: details released (D-39)', () => {
  it('only the assigned driver gets exact places, directions and the goods receipt', async () => {
    const { data } = await details(driver);
    expect(data.released).toBe(true);
    expect(data.pickup).toMatchObject({ lat: 11.5936, lng: 37.3908, directions: 'Fake: next to the fake garage, green gate' });
    expect(data.handling_notes).toBe('Fake: keep dry');
    expect(data.receipts).toHaveLength(1);
    expect(await fileLink(driver, receiptFileId)).toBe(200);
    expect(await fileLink(otherDriver, receiptFileId)).toBe(403);
    expect(JSON.stringify(data)).not.toContain('Selam');
  });

  it('collection still waits for the advance (AT4), then works; the journey starts', async () => {
    expect((await driver.client.rpc('driver_confirm_collection', { p_assignment_id: booking.assignmentId })).error?.hint).toBe('not_paid');
    const advance = await staff.client.rpc('admin_record_advance', {
      p_shipment_id: booking.shipmentId, p_method: 'mobile_money', p_external_reference: null, p_paid_at: new Date().toISOString(), p_idempotency_key: 'life-adv',
    });
    expect(advance.error).toBeNull();
    expect((await otherDriver.client.rpc('driver_confirm_collection', { p_assignment_id: booking.assignmentId })).error?.code).toBe('42501');
    expect((await driver.client.rpc('driver_confirm_collection', { p_assignment_id: booking.assignmentId })).data).toBe('collected');
    expect((await driver.client.rpc('driver_start_journey', { p_assignment_id: booking.assignmentId })).data).toBe('in_transit');
  });
});

describe('live location (AT5)', () => {
  it('only the assigned driver can send positions', async () => {
    expect((await position(otherDriver)).error?.code).toBe('42501');
    expect((await position(customer)).error?.code).toBe('42501');
  });

  it('an old position is marked stale; a fresh one is not', async () => {
    expect((await position(driver, 20)).error).toBeNull();
    expect((await latest(customer)).data[0]).toMatchObject({ is_stale: true });
    expect((await position(driver, 0, 11.7, 37.5)).error).toBeNull();
    expect((await latest(customer)).data[0]).toMatchObject({ lat: 11.7, lng: 37.5, is_stale: false });
  });

  it('another customer and other drivers cannot read the locations; the customer read has no driver identity', async () => {
    expect((await latest(otherCustomer)).data).toEqual([]);
    expect((await otherCustomer.client.from('location_updates').select('*')).data).toEqual([]);
    expect((await customer.client.from('location_updates').select('*')).data).toEqual([]);
    expect((await otherDriver.client.from('location_updates').select('*')).data).toEqual([]);
    expect(Object.keys((await latest(customer)).data[0]).sort()).toEqual(['accuracy_m', 'is_stale', 'lat', 'lng', 'recorded_at']);
  });
});

describe('delivery and settlement (AT3, AT5)', () => {
  it('delivery needs a photo and the recipient’s name; then tracking is refused', async () => {
    expect((await driver.client.rpc('driver_submit_delivery', { p_assignment_id: booking.assignmentId, p_recipient_name: 'Fake Recipient' })).error?.hint).toBe('photo_required');
    const path = await upload(driver, 'delivery-evidence', booking.assignmentId);
    expect((await finaliseUpload(driver, { bucket: 'delivery-evidence', path })).status).toBe(200);
    expect((await driver.client.rpc('driver_submit_delivery', { p_assignment_id: booking.assignmentId, p_recipient_name: ' ' })).error?.hint).toBe('recipient_required');
    expect((await driver.client.rpc('driver_submit_delivery', { p_assignment_id: booking.assignmentId, p_recipient_name: 'Fake Recipient' })).data).toBe('delivery_review');
    expect((await position(driver)).error?.code).toBe('42501');
    expect((await customer.client.storage.from('delivery-evidence').download(path)).data).toBeNull();
  });

  it('settlement before delivery is confirmed is refused; staff can send the delivery back', async () => {
    const early = await staff.client.rpc('admin_record_settlement', {
      p_shipment_id: booking.shipmentId, p_method: 'bank_transfer', p_external_reference: null, p_paid_at: new Date().toISOString(), p_idempotency_key: 'life-early',
    });
    expect(early.error?.hint).toBe('invalid_transition');
    expect((await staff.client.rpc('confirm_delivery', { p_shipment_id: booking.shipmentId, p_decision: 'reject' })).error?.hint).toBe('reason_required');
    expect((await staff.client.rpc('confirm_delivery', { p_shipment_id: booking.shipmentId, p_decision: 'reject', p_reason: 'Photo does not show the goods' })).data).toBe('in_transit');
    expect((await position(driver)).error).toBeNull();
    expect((await driver.client.rpc('driver_submit_delivery', { p_assignment_id: booking.assignmentId, p_recipient_name: 'Fake Recipient' })).data).toBe('delivery_review');
  });

  it('after confirmation the customer read returns nothing and positions are refused', async () => {
    expect((await customer.client.rpc('confirm_delivery', { p_shipment_id: booking.shipmentId, p_decision: 'confirm' })).error?.code).toBe('42501');
    expect((await staff.client.rpc('confirm_delivery', { p_shipment_id: booking.shipmentId, p_decision: 'confirm' })).data).toBe('delivered');
    expect((await latest(customer)).data).toEqual([]);
    expect((await position(driver)).error?.code).toBe('42501');
  });

  it('settlement pays the balance once: the same key changes nothing, a second settlement is impossible', async () => {
    const settle = (key: string) =>
      staff.client.rpc('admin_record_settlement', {
        p_shipment_id: booking.shipmentId, p_method: 'bank_transfer', p_external_reference: 'FAKE-BAL-1', p_paid_at: new Date().toISOString(), p_idempotency_key: key,
      });
    const first = await settle('life-settle');
    expect(first.error).toBeNull();
    expect((await settle('life-settle')).data).toBe(first.data);
    expect((await settle('life-settle-2')).error?.hint).toBe('already_recorded');

    const payouts = await driver.client.from('payouts').select('kind, amount_santim').order('kind');
    expect(payouts.data).toEqual([{ kind: 'advance', amount_santim: 300_000 }, { kind: 'balance', amount_santim: 700_000 }]);
    expect((await driver.client.from('assignments').select('status').single()).data?.status).toBe('completed');
  });

  it('the whole lifecycle is on record: reference, amounts, every status in order, journey events', async () => {
    const { data: s } = await customer.client.from('shipments').select('reference, status').eq('id', booking.shipmentId).single();
    expect(s).toEqual({ reference: booking.reference, status: 'settled' });
    const { data: f } = await staff.client.from('booking_finance').select('customer_total_santim, business_fee_santim, advance_santim, driver_balance_santim').eq('shipment_id', booking.shipmentId).single();
    expect(f).toEqual({ customer_total_santim: 1_150_000, business_fee_santim: 150_000, advance_santim: 300_000, driver_balance_santim: 700_000 });
    const timeline = await customer.client.rpc('customer_booking_timeline', { p_shipment_id: booking.shipmentId });
    expect(timeline.data.map((e: { status: string }) => e.status)).toEqual([
      'submitted', 'under_review', 'bidding_open', 'driver_selected', 'quoted', 'awaiting_payment', 'payment_review', 'paid', 'advance_paid',
      'collected', 'in_transit', 'delivery_review', 'in_transit', 'delivery_review', 'delivered', 'settled',
    ]);
    const events = await driver.client.from('journey_events').select('type').eq('shipment_id', booking.shipmentId).order('at');
    expect(events.data?.map((e) => e.type)).toEqual(['collected', 'journey_started', 'delivery_submitted', 'delivery_rejected', 'delivery_submitted', 'delivery_confirmed']);
    expect(await status()).toBe('settled');
  });
});
