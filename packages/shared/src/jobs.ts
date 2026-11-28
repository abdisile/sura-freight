import { z } from 'zod';

import { optionalText, parseDecimal } from './drivers';
import { birrAmount } from './money';

/**
 * Jobs and bids (ARCHITECTURE.md §3.4). Error messages are i18n keys. The database repeats every
 * rule (bids insert policy, admin_publish_job), so these are for usability.
 */

export const JOB_STATUSES = ['open', 'closed', 'awarded', 'withdrawn'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const BID_STATUSES = ['submitted', 'withdrawn', 'selected', 'not_selected'] as const;
export type BidStatus = (typeof BID_STATUSES)[number];

/** Driver's bid (D-23: price, vehicle and earliest availability). `today` is YYYY-MM-DD. */
export const bidSchema = (today: string) =>
  z.object({
    price: birrAmount,
    vehicleId: z.string().min(1, 'errors.chooseOne'),
    availableFrom: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'errors.required')
      .refine((d) => d >= today, 'errors.dateInPast'),
    note: optionalText(500),
  });

/** Staff publishing a job. The goods summary must not identify the customer (written by staff). */
export const publishJobSchema = z.object({
  goodsSummary: z.string().trim().min(3, 'errors.descriptionTooShort').max(500, 'errors.tooLong'),
  requiredVehicleCategory: z.string().transform((v) => (v === '' ? null : v)),
  approxDistanceKm: z.string().transform((value, ctx) => {
    const n = parseDecimal(value);
    if (n === null) return null;
    if (Number.isNaN(n) || !Number.isInteger(n) || n < 1 || n > 5000) {
      ctx.addIssue({ code: 'custom', message: 'errors.numberInvalid' });
      return z.NEVER;
    }
    return n;
  }),
  /** From a datetime-local input (local time), must be at least 10 minutes ahead. */
  bidDeadline: z
    .string()
    .min(1, 'errors.required')
    .refine((v) => !Number.isNaN(new Date(v).getTime()), 'errors.required')
    .refine((v) => new Date(v).getTime() > Date.now() + 10 * 60_000, 'errors.deadlinePast')
    .transform((v) => new Date(v).toISOString()),
});

/** Time left until a deadline, for "Closes in 5 h" labels. Null when it has passed. */
export function timeLeft(deadline: string, now = Date.now()): { days: number; hours: number; minutes: number } | null {
  const ms = new Date(deadline).getTime() - now;
  if (!(ms > 0)) return null;
  const minutes = Math.floor(ms / 60_000);
  return { days: Math.floor(minutes / 1440), hours: Math.floor((minutes % 1440) / 60), minutes: minutes % 60 };
}
