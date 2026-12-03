// Staff notifications (2026-12-03): staff hear about work waiting for them, e.g. a customer's payment
// to verify. Only staff with the permission for that step are told, never the person who acted, and
// customers and drivers never see these. Payloads carry at most a reference, job code or status.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bookingWithDriver } from './helpers/bookings';
import { FAKE_PNG, finaliseUpload } from './helpers/documents';
import { makeApprovedDriver } from './helpers/drivers';
import { createTestUser, deleteTestUsers, serviceClient, upgradeToMfa, type TestUser } from './helpers/users';

let customer: TestUser;
let staff: TestUser; // does every step (the one who acts)
let reviewer: TestUser; // review_shipments only
let payments: TestUser; // verify_payments only
let jobs: TestUser; // manage_jobs only
let driver: TestUser;
let booking: { shipmentId: string; reference: string; assignmentId: string };
let jobCode: string;
const driverFiles: string[] = [];
const proofFiles: string[] = [];

type Note = { i18n_key: string; type: string; params: Record<string, string>; subject_type: string | null; subject_id: string | null };
const notes = async (user: TestUser): Promise<Note[]> =>
  ((await user.client.from('notifications').select('i18n_key, type, params, subject_type, subject_id').like('type', 'staff.%')).data ?? []) as Note[];
const keysAbout = async (user: TestUser, subjectId: string) => (await notes(user)).filter((n) => n.subject_id === subjectId).map((n) => n.i18n_key).sort();

beforeAll(async () => {
  [customer, staff, reviewer, payments, jobs, driver] = await Promise.all([
    createTestUser('customer'),
    createTestUser('admin', { permissions: ['review_shipments', 'manage_jobs', 'verify_documents', 'verify_payments', 'record_payouts'] }),
    createTestUser('admin', { permissions: ['review_shipments'] }),
    createTestUser('admin', { permissions: ['verify_payments'] }),
    createTestUser('admin', { permissions: ['manage_jobs'] }),
    createTestUser('driver'),
  ]);
  await upgradeToMfa(staff);
  const made = await makeApprovedDriver(driver, staff, { category_code: 'medium_truck', capacity_kg: 8000 });
  driverFiles.push(...made.paths);
  booking = await bookingWithDriver({ customer, staff, driver, vehicleId: made.vehicleId, priceSantim: 1_000_000 });
  jobCode = (await staff.client.from('job_posts').select('job_code').eq('shipment_id', booking.shipmentId).single()).data!.job_code;

  // The customer accepts the quote and pays: the step the staff who verify payments must hear about.
  const quote = await staff.client.rpc('admin_send_quote', { p_shipment_id: booking.shipmentId, p_fee_santim: 150_000, p_advance_santim: 300_000 });
  if (quote.error) throw new Error(`quote: ${quote.error.message}`);
  const accepted = await customer.client.rpc('customer_accept_quote', { p_quote_id: quote.data });
  if (accepted.error) throw new Error(`accept: ${accepted.error.message}`);
  const path = `${booking.shipmentId}/${randomUUID()}.png`;
  const upload = await customer.client.storage.from('payment-proofs').upload(path, FAKE_PNG, { contentType: 'image/png' });
  if (upload.error) throw new Error(`proof upload: ${upload.error.message}`);
  proofFiles.push(path);
  const proof = await finaliseUpload(customer, { bucket: 'payment-proofs', path });
  const paid = await customer.client.rpc('customer_submit_payment', {
    p_shipment_id: booking.shipmentId,
    p: { method: 'bank_transfer', transaction_ref: `FT-NOTE-${randomUUID().slice(0, 8)}`, amount_santim: 1_150_000, paid_on: new Date().toISOString().slice(0, 10), proof_id: proof.body.id, idempotency_key: randomUUID() },
  });
  if (paid.error) throw new Error(`pay: ${paid.error.message}`);
}, 240_000);

afterAll(async () => {
  if (driverFiles.length) await serviceClient.storage.from('driver-documents').remove(driverFiles);
  if (proofFiles.length) await serviceClient.storage.from('payment-proofs').remove(proofFiles);
  await serviceClient.rpc('purge_test_shipments', { p_customer_ids: [customer.id] });
  const driverId = driver.id;
  await deleteTestUsers();
  // Notifications about a deleted driver go with the account.
  const { count } = await serviceClient.from('notifications').select('id', { count: 'exact', head: true }).eq('subject_id', driverId);
  expect(count).toBe(0);
});

describe('staff notifications', () => {
  it('a customer paying reaches the staff who verify payments (and only that step reaches them)', async () => {
    expect(await keysAbout(payments, booking.shipmentId)).toEqual(['notify.staff.paymentToVerify']);
  });

  it('a new request reaches the staff who review requests', async () => {
    expect(await keysAbout(reviewer, booking.shipmentId)).toEqual(['notify.staff.requestSubmitted']);
  });

  it('job staff hear about the review being done, each bid, and the quote to send', async () => {
    expect(await keysAbout(jobs, booking.shipmentId)).toEqual(['notify.staff.newBid', 'notify.staff.quoteToSend', 'notify.staff.readyToPublish']);
    const bid = (await notes(jobs)).find((n) => n.i18n_key === 'notify.staff.newBid');
    expect(bid?.params).toEqual({ job_code: jobCode, reference: booking.reference });
  });

  it('the person who acted is never told about their own step', async () => {
    // staff reviewed, published, selected and quoted: readyToPublish and quoteToSend were their own doing.
    expect(await keysAbout(staff, booking.shipmentId)).toEqual(['notify.staff.newBid', 'notify.staff.paymentToVerify', 'notify.staff.requestSubmitted']);
  });

  it('a driver sending their registration reaches the staff who check documents', async () => {
    expect(await keysAbout(staff, driver.id)).toEqual(['notify.staff.driverToReview']);
    expect(await keysAbout(reviewer, driver.id)).toEqual([]);
  });

  it('customers and drivers never see staff notifications', async () => {
    expect(await notes(customer)).toEqual([]);
    expect(await notes(driver)).toEqual([]);
  });

  it('payloads carry at most a reference, job code or status, and link by id only', async () => {
    for (const user of [staff, reviewer, payments, jobs]) {
      for (const n of await notes(user)) {
        expect(Object.keys(n.params).every((k) => ['reference', 'job_code', 'status'].includes(k))).toBe(true);
        expect(['shipment', 'driver']).toContain(n.subject_type);
      }
    }
  });

  it('staff can mark their own notification read', async () => {
    const { data } = await payments.client.from('notifications').select('id').eq('subject_id', booking.shipmentId).single();
    const marked = await payments.client.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', data!.id).select('read_at');
    expect(marked.data?.[0]?.read_at).toBeTruthy();
    // ...but nobody can read someone else's.
    expect((await reviewer.client.from('notifications').select('id').eq('id', data!.id)).data).toEqual([]);
  });

  it('deleting the booking removes every notification about it', async () => {
    await serviceClient.rpc('purge_test_shipments', { p_customer_ids: [customer.id] });
    const bySubject = await serviceClient.from('notifications').select('id', { count: 'exact', head: true }).eq('subject_id', booking.shipmentId);
    const byReference = await serviceClient.from('notifications').select('id', { count: 'exact', head: true }).eq('params->>reference', booking.reference);
    expect([bySubject.count, byReference.count]).toEqual([0, 0]);
  });
});
