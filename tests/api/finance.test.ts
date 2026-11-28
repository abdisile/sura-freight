// M5.8: quote, payment and advance, proven through the public API (AT4, AT6, idempotency, who sees what).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bookingWithDriver } from './helpers/bookings';
import { FAKE_PNG, finaliseUpload } from './helpers/documents';
import { makeApprovedDriver } from './helpers/drivers';
import { anonClient, createTestUser, deleteTestUsers, serviceClient, upgradeToMfa, type TestUser } from './helpers/users';

let customer: TestUser;
let otherCustomer: TestUser;
let staff: TestUser; // all money permissions
let jobsOnly: TestUser; // manage_jobs + review_shipments, no payment permissions
let driver: TestUser;
let booking: { shipmentId: string; reference: string; assignmentId: string };
let quoteId: string;
let paymentId: string;
const driverFiles: string[] = [];
const proofFiles: string[] = [];

const today = () => new Date().toISOString().slice(0, 10);
const status = async () => (await customer.client.from('shipments').select('status').eq('id', booking.shipmentId).single()).data?.status;

async function uploadProof(user: TestUser) {
  const path = `${booking.shipmentId}/${randomUUID()}.png`;
  const { error } = await user.client.storage.from('payment-proofs').upload(path, FAKE_PNG, { contentType: 'image/png' });
  if (!error) proofFiles.push(path);
  return { path, error };
}

beforeAll(async () => {
  [customer, otherCustomer, staff, jobsOnly, driver] = await Promise.all([
    createTestUser('customer'),
    createTestUser('customer'),
    createTestUser('admin', { permissions: ['review_shipments', 'manage_jobs', 'verify_documents', 'verify_payments', 'record_payouts'] }),
    createTestUser('admin', { permissions: ['review_shipments', 'manage_jobs'] }),
    createTestUser('driver'),
  ]);
  await Promise.all([upgradeToMfa(staff), upgradeToMfa(jobsOnly)]);
  const made = await makeApprovedDriver(driver, staff, { category_code: 'medium_truck', capacity_kg: 8000 });
  driverFiles.push(...made.paths);
  booking = await bookingWithDriver({ customer, staff, driver, vehicleId: made.vehicleId, priceSantim: 1_000_000 });
}, 180_000);

afterAll(async () => {
  if (driverFiles.length) await serviceClient.storage.from('driver-documents').remove(driverFiles);
  if (proofFiles.length) await serviceClient.storage.from('payment-proofs').remove(proofFiles);
  await serviceClient.rpc('purge_test_shipments', { p_customer_ids: [customer.id, otherCustomer.id] });
  await deleteTestUsers();
});

describe('quote (AT6)', () => {
  it('refuses a negative fee and an advance above the driver price; customers cannot quote', async () => {
    const send = (fee: number, advance: number, user = staff) =>
      user.client.rpc('admin_send_quote', { p_shipment_id: booking.shipmentId, p_fee_santim: fee, p_advance_santim: advance });
    expect((await send(-1, 0)).error?.hint).toBe('invalid_fee');
    expect((await send(150_000, 1_000_001)).error?.hint).toBe('invalid_advance');
    expect((await send(150_000, 300_000, customer)).error?.code).toBe('42501');
  });

  it('worked example: 10,000 + 1,500 = 11,500; advance 3,000 → balance 7,000. Re-quoting replaces the open quote', async () => {
    const first = await staff.client.rpc('admin_send_quote', { p_shipment_id: booking.shipmentId, p_fee_santim: 200_000, p_advance_santim: 0 });
    expect(first.error).toBeNull();
    const second = await jobsOnly.client.rpc('admin_send_quote', { p_shipment_id: booking.shipmentId, p_fee_santim: 150_000, p_advance_santim: 300_000 });
    expect(second.error).toBeNull();
    quoteId = second.data;

    const { data: finance } = await staff.client.from('booking_finance').select('*').eq('shipment_id', booking.shipmentId).single();
    expect(finance).toMatchObject({ driver_price_santim: 1_000_000, business_fee_santim: 150_000, customer_total_santim: 1_150_000, advance_santim: 300_000, driver_balance_santim: 700_000 });
    const quotes = await customer.client.from('quotes').select('id, status, total_santim').eq('shipment_id', booking.shipmentId).order('sent_at');
    expect(quotes.data?.map((q) => [q.status, q.total_santim])).toEqual([['superseded', 1_200_000], ['sent', 1_150_000]]);
    expect(await status()).toBe('quoted');
  });

  it('the customer never receives the driver price or fee; the driver never receives the fee or total', async () => {
    const { data: quote } = await customer.client.from('quotes').select('*').eq('id', quoteId).single();
    expect(Object.keys(quote!).filter((k) => /driver|fee|advance|balance/.test(k))).toEqual([]);
    expect((await customer.client.from('booking_finance').select('*')).data).toEqual([]);
    expect((await driver.client.from('booking_finance').select('*')).data).toEqual([]);
    expect((await driver.client.from('quotes').select('*')).data).toEqual([]);
    const money = await driver.client.rpc('driver_assignment_money', { p_assignment_id: booking.assignmentId });
    expect(money.data[0]).toMatchObject({ agreed_driver_price_santim: 1_000_000, advance_santim: 300_000, balance_santim: 700_000, advance_paid_at: null });
    expect(Object.keys(money.data[0]).filter((k) => /fee|total|customer/.test(k))).toEqual([]);
  });

  it('only the booking’s customer can accept', async () => {
    expect((await otherCustomer.client.rpc('customer_accept_quote', { p_quote_id: quoteId })).error?.code).toBe('42501');
    expect((await customer.client.rpc('customer_accept_quote', { p_quote_id: quoteId })).data).toBe('awaiting_payment');
  });
});

describe('payment (AT4)', () => {
  it('proof uploads only by the owner while awaiting payment; others cannot read it', async () => {
    expect((await uploadProof(otherCustomer)).error).not.toBeNull();
    const { path, error } = await uploadProof(customer);
    expect(error).toBeNull();
    expect((await driver.client.storage.from('payment-proofs').download(path)).data).toBeNull();
    expect((await anonClient().storage.from('payment-proofs').download(path)).data).toBeNull();
    expect((await jobsOnly.client.storage.from('payment-proofs').download(path)).data).toBeNull();
    expect((await staff.client.storage.from('payment-proofs').download(path)).data).not.toBeNull();
  });

  it('submitting moves the booking only to payment_review, never to paid; repeating changes nothing', async () => {
    const proof = await finaliseUpload(customer, { bucket: 'payment-proofs', path: proofFiles[0] });
    expect(proof.status).toBe(200);
    const body = {
      method: 'bank_transfer',
      transaction_ref: 'FT-TEST-0001',
      amount_santim: 1_150_000,
      paid_on: today(),
      proof_id: proof.body.id,
      idempotency_key: 'submit-1',
    };
    const first = await customer.client.rpc('customer_submit_payment', { p_shipment_id: booking.shipmentId, p: body });
    expect(first.error).toBeNull();
    paymentId = first.data;
    expect(await status()).toBe('payment_review');
    const again = await customer.client.rpc('customer_submit_payment', { p_shipment_id: booking.shipmentId, p: body });
    expect(again.data).toBe(paymentId);
    expect(await status()).toBe('payment_review');
  });

  it('a customer cannot verify, update or read staff details of payments', async () => {
    const verify = await customer.client.rpc('admin_verify_payment', {
      p_payment_id: paymentId, p_decision: 'verify', p_amount_received_santim: 1_150_000, p_reason: null, p_note: null, p_idempotency_key: 'x',
    });
    expect(verify.error?.code).toBe('42501');
    expect((await customer.client.from('payments').update({ status: 'verified' }).eq('id', paymentId)).error?.code).toBe('42501');
    expect((await customer.client.from('payments').select('*')).data).toEqual([]);
    const own = await customer.client.rpc('customer_payments', { p_shipment_id: booking.shipmentId });
    expect(own.data[0]).toMatchObject({ id: paymentId, status: 'submitted' });
    expect(Object.keys(own.data[0])).not.toContain('flags');
    expect(Object.keys(own.data[0])).not.toContain('verification_note');
  });

  it('staff without verify_payments cannot verify; underpayment is flagged and stays in review (D-33)', async () => {
    const args = { p_payment_id: paymentId, p_decision: 'verify', p_amount_received_santim: 1_000_000, p_reason: null, p_note: 'only 10,000 arrived', p_idempotency_key: 'under-1' };
    expect((await jobsOnly.client.rpc('admin_verify_payment', args)).error?.code).toBe('42501');
    expect((await staff.client.rpc('admin_verify_payment', args)).data).toBe('submitted');
    expect((await staff.client.from('payments').select('flags').eq('id', paymentId).single()).data?.flags).toContain('underpaid');
    expect(await status()).toBe('payment_review');
  });

  it('rejecting needs a reason, which the customer sees; the booking awaits payment again', async () => {
    const reject = (reason: string | null) =>
      staff.client.rpc('admin_verify_payment', { p_payment_id: paymentId, p_decision: 'reject', p_amount_received_santim: 1_000_000, p_reason: reason, p_note: null, p_idempotency_key: 'reject-1' });
    expect((await reject(null)).error?.hint).toBe('reason_required');
    expect((await reject('Only 10,000 birr arrived. Please pay the remaining amount.')).data).toBe('rejected');
    expect(await status()).toBe('awaiting_payment');
    const own = await customer.client.rpc('customer_payments', { p_shipment_id: booking.shipmentId });
    expect(own.data[0].rejection_reason).toContain('10,000');
  });

  it('a reused transaction reference is flagged, not refused', async () => {
    const { path } = await uploadProof(customer);
    const proof = await finaliseUpload(customer, { bucket: 'payment-proofs', path });
    const second = await customer.client.rpc('customer_submit_payment', {
      p_shipment_id: booking.shipmentId,
      p: { method: 'mobile_money', transaction_ref: 'ft-test 0001', amount_santim: 1_150_000, paid_on: today(), proof_id: proof.body.id, idempotency_key: 'submit-2' },
    });
    expect(second.error).toBeNull();
    paymentId = second.data;
    expect((await staff.client.from('payments').select('flags').eq('id', paymentId).single()).data?.flags).toEqual(['duplicate_txn_ref']);
    // M8.1 (S-06): the earlier payment with the same reference is flagged too, so staff see it on both.
    const earlier = await staff.client.from('payments').select('flags').eq('shipment_id', booking.shipmentId).neq('id', paymentId);
    expect(earlier.data?.every((p) => (p.flags as string[]).includes('duplicate_txn_ref'))).toBe(true);
  });

  it('verifying is idempotent: the same key changes nothing, a new key cannot decide twice', async () => {
    const verify = (key: string) =>
      staff.client.rpc('admin_verify_payment', { p_payment_id: paymentId, p_decision: 'verify', p_amount_received_santim: 1_150_000, p_reason: null, p_note: null, p_idempotency_key: key });
    // M8.1 (S-05): a missing decision is refused; it used to count as "verify".
    const noDecision = await staff.client.rpc('admin_verify_payment', {
      p_payment_id: paymentId, p_decision: null, p_amount_received_santim: 1_150_000, p_reason: null, p_note: null, p_idempotency_key: 'verify-0',
    });
    expect(noDecision.error?.hint).toBe('invalid_decision');
    expect(await status()).toBe('payment_review');
    expect((await verify('verify-1')).data).toBe('verified');
    expect(await status()).toBe('paid');
    const historyBefore = (await staff.client.from('shipment_status_history').select('id').eq('shipment_id', booking.shipmentId)).data?.length;
    expect((await verify('verify-1')).data).toBe('verified');
    expect((await staff.client.from('shipment_status_history').select('id').eq('shipment_id', booking.shipmentId)).data?.length).toBe(historyBefore);
    expect((await verify('verify-2')).error?.hint).toBe('already_decided');
  });
});

describe('advance', () => {
  it('only staff with record_payouts; the same key changes nothing; a second advance is impossible', async () => {
    const record = (key: string, user = staff) =>
      user.client.rpc('admin_record_advance', {
        p_shipment_id: booking.shipmentId, p_method: 'bank_transfer', p_external_reference: 'FAKE-TRF-77', p_paid_at: new Date().toISOString(), p_idempotency_key: key,
      });
    expect((await record('adv-0', jobsOnly)).error?.code).toBe('42501');
    const first = await record('adv-1');
    expect(first.error).toBeNull();
    expect(await status()).toBe('advance_paid');
    expect((await record('adv-1')).data).toBe(first.data);
    expect((await record('adv-2')).error?.hint).toBe('already_recorded');
    // M8.1 (S-09): the advance's key cannot be reused to "record" the settlement.
    const settleWithAdvanceKey = await staff.client.rpc('admin_record_settlement', {
      p_shipment_id: booking.shipmentId, p_method: 'bank_transfer', p_external_reference: 'FAKE-TRF-78', p_paid_at: new Date().toISOString(), p_idempotency_key: 'adv-1',
    });
    expect(settleWithAdvanceKey.error?.hint).toBe('key_reused');
    expect((await staff.client.from('payouts').select('id').eq('assignment_id', booking.assignmentId)).data).toHaveLength(1);
  });

  it('the driver sees their advance and balance, and is notified', async () => {
    const payouts = await driver.client.from('payouts').select('kind, amount_santim');
    expect(payouts.data).toEqual([{ kind: 'advance', amount_santim: 300_000 }]);
    const money = await driver.client.rpc('driver_assignment_money', { p_assignment_id: booking.assignmentId });
    expect(money.data[0].advance_paid_at).not.toBeNull();
    expect(money.data[0].balance_santim).toBe(700_000);
    const notes = await driver.client.from('notifications').select('i18n_key');
    expect(notes.data?.map((n) => n.i18n_key)).toContain('notify.advancePaid');
    expect((await customer.client.from('payouts').select('*')).data).toEqual([]);
  });

  it('the customer timeline shows each money step', async () => {
    const timeline = await customer.client.rpc('customer_booking_timeline', { p_shipment_id: booking.shipmentId });
    expect(timeline.data?.map((e: { status: string }) => e.status).slice(-7)).toEqual([
      'quoted', 'awaiting_payment', 'payment_review', 'awaiting_payment', 'payment_review', 'paid', 'advance_paid',
    ]);
  });
});
