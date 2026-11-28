import { describe, expect, it } from 'vitest';

import { fieldErrors } from '../../packages/shared/src/auth/schemas';
import { bidSchema, publishJobSchema, timeLeft } from '../../packages/shared/src/jobs';
import { formatSantim, parseBirrToSantim, paymentSchema } from '../../packages/shared/src/money';

const errs = (result: { error?: Parameters<typeof fieldErrors>[0] }) => fieldErrors(result.error!);

describe('money in integer santim', () => {
  it('parses birr text exactly, without floating point', () => {
    expect(parseBirrToSantim('18500')).toBe(1_850_000);
    expect(parseBirrToSantim('18,500.5')).toBe(1_850_050);
    expect(parseBirrToSantim(' 0.10 ')).toBe(10);
    expect(parseBirrToSantim('0.29')).toBe(29); // 0.29 * 100 would be 28.999… with floats
    expect(parseBirrToSantim('')).toBeNull();
    expect(parseBirrToSantim('12.345')).toBeNaN();
    expect(parseBirrToSantim('-5')).toBeNaN();
    expect(parseBirrToSantim('1e5')).toBeNaN();
  });

  it('adds amounts exactly: "0.1" + "0.2" birr is 30 santim (floats would give 30.000000000000004)', () => {
    expect((0.1 + 0.2) * 100).not.toBe(30); // 30.000000000000004: why floats are never used
    expect(parseBirrToSantim('0.1')! + parseBirrToSantim('0.2')!).toBe(30);
    expect(Number.isInteger(parseBirrToSantim('19.99')!)).toBe(true);
  });

  it('formats santim as birr', () => {
    expect(formatSantim(1_850_050)).toBe('ETB 18,500.50');
    expect(formatSantim(5)).toBe('ETB 0.05');
    expect(formatSantim(100_000_000_00)).toBe('ETB 100,000,000.00');
  });
});

describe('bids and publishing', () => {
  const bid = bidSchema('2026-11-28');

  it('turns the price into santim and checks the date', () => {
    expect(bid.parse({ price: '18,500', vehicleId: 'v1', availableFrom: '2026-11-30', note: '' })).toMatchObject({ price: 1_850_000, note: null });
    expect(errs(bid.safeParse({ price: '0', vehicleId: '', availableFrom: '2026-11-27', note: '' }))).toMatchObject({
      price: 'errors.mustBePositive',
      vehicleId: 'errors.chooseOne',
      availableFrom: 'errors.dateInPast',
    });
    expect(errs(bid.safeParse({ price: 'abc', vehicleId: 'v1', availableFrom: '2026-11-30', note: '' }))).toMatchObject({ price: 'errors.amountInvalid' });
  });

  it('needs a goods summary and a future deadline', () => {
    const soon = new Date(Date.now() + 5 * 60_000).toISOString();
    expect(errs(publishJobSchema.safeParse({ goodsSummary: 'x', requiredVehicleCategory: '', approxDistanceKm: '0', bidDeadline: soon }))).toMatchObject({
      goodsSummary: 'errors.descriptionTooShort',
      approxDistanceKm: 'errors.numberInvalid',
      bidDeadline: 'errors.deadlinePast',
    });
    const later = new Date(Date.now() + 86_400_000).toISOString();
    expect(publishJobSchema.parse({ goodsSummary: '50 sacks', requiredVehicleCategory: '', approxDistanceKm: '', bidDeadline: later })).toMatchObject({
      requiredVehicleCategory: null,
      approxDistanceKm: null,
    });
  });

  it('counts down to a deadline', () => {
    const now = Date.parse('2026-11-28T10:00:00Z');
    expect(timeLeft('2026-11-29T15:30:00Z', now)).toEqual({ days: 1, hours: 5, minutes: 30 });
    expect(timeLeft('2026-11-28T09:00:00Z', now)).toBeNull();
  });
});

describe('payment details (D-30)', () => {
  const schema = paymentSchema('2026-11-28');
  it('needs a method, a transaction reference, an amount and a date not in the future', () => {
    expect(schema.parse({ method: 'bank_transfer', accountId: '', transactionRef: ' FT123 ', amount: '11,500', paidOn: '2026-11-28' })).toMatchObject({
      accountId: null,
      transactionRef: 'FT123',
      amount: 1_150_000,
    });
    expect(errs(schema.safeParse({ method: '', accountId: '', transactionRef: 'x', amount: '0', paidOn: '2026-11-29' }))).toMatchObject({
      method: 'errors.chooseOne',
      transactionRef: 'errors.txnRequired',
      amount: 'errors.mustBePositive',
      paidOn: 'errors.dateFuture',
    });
  });
});
