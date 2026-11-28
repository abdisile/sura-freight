import { z } from 'zod';

/**
 * Money is always an integer number of santim (1 birr = 100 santim). Never floats (CLAUDE.md).
 * Parsing works on the text digits, so 0.1 + 0.2 style rounding errors cannot happen.
 */

export const MAX_SANTIM = 100_000_000_000; // 1 billion birr: far above any real freight price

/** "1,250.5" → 125050; "" → null; anything else invalid → NaN. Commas and spaces are ignored. */
export function parseBirrToSantim(input: string): number | null {
  const cleaned = input.replace(/[\s,]/g, '');
  if (cleaned === '') return null;
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return Number.NaN;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

/** 125050 → "ETB 1,250.50". Whole thousands are grouped; always two decimals. */
export function formatSantim(santim: number): string {
  if (!Number.isSafeInteger(santim)) return 'ETB —';
  const negative = santim < 0;
  const abs = Math.abs(santim);
  const whole = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const cents = String(abs % 100).padStart(2, '0');
  return `${negative ? '−' : ''}ETB ${whole}.${cents}`;
}

/** Form field: a birr amount entered as text, returned as integer santim. */
export const birrAmount = z.string().transform((value, ctx) => {
  const santim = parseBirrToSantim(value);
  if (santim === null) {
    ctx.addIssue({ code: 'custom', message: 'errors.required' });
    return z.NEVER;
  }
  if (Number.isNaN(santim)) {
    ctx.addIssue({ code: 'custom', message: 'errors.amountInvalid' });
    return z.NEVER;
  }
  if (santim <= 0) {
    ctx.addIssue({ code: 'custom', message: 'errors.mustBePositive' });
    return z.NEVER;
  }
  if (santim > MAX_SANTIM) {
    ctx.addIssue({ code: 'custom', message: 'errors.tooLarge' });
    return z.NEVER;
  }
  return santim;
});

export const PAYMENT_METHODS = ['bank_transfer', 'mobile_money'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Customer payment details (D-30). `today` is YYYY-MM-DD; the proof is checked separately. */
export const paymentSchema = (today: string) =>
  z.object({
    method: z.enum(PAYMENT_METHODS, 'errors.chooseOne'),
    accountId: z.string().transform((v) => (v === '' ? null : v)),
    transactionRef: z.string().trim().min(3, 'errors.txnRequired').max(100, 'errors.tooLong'),
    amount: birrAmount,
    paidOn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'errors.required')
      .refine((d) => d <= today, 'errors.dateFuture'),
  });
