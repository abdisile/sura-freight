import { z } from 'zod';

/**
 * Driver registration and vehicle forms (brief page 3, D-16 units). Error messages are i18n keys.
 * The database repeats every rule (migration 20261114080908), so these are for usability.
 */

export const DRIVER_APPROVAL_STATUSES = ['draft', 'pending', 'changes_requested', 'approved', 'suspended', 'rejected'] as const;
export type DriverApprovalStatus = (typeof DRIVER_APPROVAL_STATUSES)[number];

/** Steps a driver completes before submitting (documents arrive with task 3.8). */
export const DRIVER_MISSING_ITEMS = [
  'licence_number',
  'licence_expiry',
  'driving_experience_years',
  'familiar_regions',
  'emergency_contact',
  'vehicle',
] as const;

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'errors.tooLong')
    .transform((value) => (value === '' ? null : value));

/** Turns "12,5" or " 12.5 " into 12.5; empty string into null. */
export function parseDecimal(value: string): number | null {
  const cleaned = value.replace(/\s/g, '').replace(',', '.');
  if (cleaned === '') return null;
  return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : Number.NaN;
}

export const requiredNumber = (max: number, { integer = false, positive = true } = {}) =>
  z.string().transform((value, ctx) => {
    const n = parseDecimal(value);
    if (n === null) {
      ctx.addIssue({ code: 'custom', message: 'errors.required' });
      return z.NEVER;
    }
    if (Number.isNaN(n) || (integer && !Number.isInteger(n))) {
      ctx.addIssue({ code: 'custom', message: 'errors.numberInvalid' });
      return z.NEVER;
    }
    if (positive ? n <= 0 : n < 0) {
      ctx.addIssue({ code: 'custom', message: 'errors.mustBePositive' });
      return z.NEVER;
    }
    if (n > max) {
      ctx.addIssue({ code: 'custom', message: 'errors.tooLarge' });
      return z.NEVER;
    }
    return n;
  });

export const optionalCentimetres = (max: number) =>
  z.string().transform((value, ctx) => {
    const n = parseDecimal(value);
    if (n === null) return null;
    if (Number.isNaN(n) || !Number.isInteger(n) || n <= 0) {
      ctx.addIssue({ code: 'custom', message: 'errors.numberInvalid' });
      return z.NEVER;
    }
    if (n > max) {
      ctx.addIssue({ code: 'custom', message: 'errors.tooLarge' });
      return z.NEVER;
    }
    return n;
  });

/** Today as YYYY-MM-DD in the device's local time. */
export function todayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const driverDetailsSchema = z.object({
  licenceNumber: z.string().trim().min(3, 'errors.required').max(40, 'errors.tooLong'),
  licenceExpiry: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'errors.required')
    .refine((value) => value > todayIso(), 'errors.dateInPast'),
  experienceYears: requiredNumber(70, { integer: true, positive: false }),
  freightExperience: optionalText(1000),
  regions: z.array(z.string()).min(1, 'errors.chooseOne'),
  routes: optionalText(1000),
  emergencyName: z.string().trim().min(2, 'errors.required').max(200, 'errors.tooLong'),
  emergencyRelationship: optionalText(100),
  emergencyPhone: z
    .string()
    .transform((value) => value.replace(/[\s\-().]/g, ''))
    .transform((value) => (value.startsWith('0') && value.length === 10 ? `+251${value.slice(1)}` : value))
    .refine((value) => value.length > 0, 'errors.required')
    .refine((value) => /^\+[1-9]\d{7,14}$/.test(value), 'errors.phoneAnyInvalid'),
});

export type DriverDetailsInput = z.input<typeof driverDetailsSchema>;

/** Plate as stored: upper-case, no spaces (database trigger does the same). */
export function normalisePlate(value: string): string {
  return value.toUpperCase().replace(/\s/g, '');
}

export const vehicleSchema = z
  .object({
    categoryCode: z.string().min(1, 'errors.chooseOne'),
    brand: z.string().trim().min(1, 'errors.required').max(60, 'errors.tooLong'),
    model: z.string().trim().min(1, 'errors.required').max(60, 'errors.tooLong'),
    plate: z
      .string()
      .transform(normalisePlate)
      .refine((value) => value.length > 0, 'errors.required')
      .refine((value) => /^[A-Z0-9-]{3,15}$/.test(value), 'errors.plateInvalid'),
    capacity: requiredNumber(100_000),
    capacityUnit: z.enum(['kg', 't']),
    length: optionalCentimetres(3000),
    width: optionalCentimetres(500),
    height: optionalCentimetres(500),
    odometer: requiredNumber(5_000_000, { integer: true, positive: false }),
    odometerUnit: z.enum(['km', 'mi']),
  })
  // Stored in kilograms (D-16); 2 decimals.
  .transform((v) => ({ ...v, capacityKg: Math.round((v.capacityUnit === 't' ? v.capacity * 1000 : v.capacity) * 100) / 100 }))
  .refine((v) => v.capacityKg <= 100_000, { path: ['capacity'], message: 'errors.tooLarge' });

export type VehicleInput = z.input<typeof vehicleSchema>;
