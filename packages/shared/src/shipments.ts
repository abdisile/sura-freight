import { z } from 'zod';

import { optionalCentimetres, optionalText, requiredNumber } from './drivers';

/**
 * Customer shipment request (brief page 3; ARCHITECTURE.md §3.3). Error messages are i18n keys.
 * The database repeats every rule in customer_submit_shipment(), so these are for usability.
 */

export const BOOKING_STATUSES = [
  'submitted', 'under_review', 'bidding_open', 'driver_selected', 'quoted', 'awaiting_payment',
  'payment_review', 'paid', 'advance_paid', 'collected', 'in_transit', 'delivery_review', 'delivered', 'settled',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const PREFERRED_WINDOWS = ['morning', 'afternoon', 'full_day'] as const;
export type PreferredWindow = (typeof PREFERRED_WINDOWS)[number];

export const MAX_WEIGHT_KG = 100_000;

// ---------------------------------------------------------------------------------------------
// Reference numbers (D-28): FE-YYMM-NNNNN-K. Mirrors app.reference_check_char() in SQL.
// ---------------------------------------------------------------------------------------------

const CHECK_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXY'; // 23 letters: a prime, so any single wrong digit changes the letter

export function referenceCheckChar(digits: string): string {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) sum += Number(digits[i]) * (i + 1);
  return CHECK_LETTERS[sum % 23];
}

/** True for a well-formed reference whose check letter matches (catches most typing mistakes). */
export function isValidReference(reference: string): boolean {
  const match = /^([A-Z]{1,5})-(\d{4})-(\d{5,})-([A-Z])$/.exec(reference.trim().toUpperCase());
  return !!match && referenceCheckChar(match[2] + match[3]) === match[4];
}

// ---------------------------------------------------------------------------------------------
// Locations (D-17): a maps link and/or explicit coordinates. A link only gives coordinates when it
// plainly contains them; otherwise staff are told "coordinates missing". Mirrors app.coords_from_maps_url().
// ---------------------------------------------------------------------------------------------

export function coordsFromMapsUrl(url: string | null | undefined): { lat: number; lng: number } | null {
  const match = /(?:@|[?&](?:q|query|ll)=)(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/.exec(url ?? '');
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

const coordinate = (limit: number) =>
  z.string().transform((value, ctx) => {
    const cleaned = value.trim().replace(',', '.');
    if (cleaned === '') return null;
    const n = Number(cleaned);
    if (!/^-?\d{1,3}(\.\d+)?$/.test(cleaned) || Math.abs(n) > limit) {
      ctx.addIssue({ code: 'custom', message: 'errors.coordsInvalid' });
      return z.NEVER;
    }
    return Math.round(n * 1e6) / 1e6;
  });

export const placeSchema = z
  .object({
    mapsUrl: z
      .string()
      .trim()
      .max(500, 'errors.tooLong')
      .refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), 'errors.urlInvalid')
      .transform((v) => (v === '' ? null : v)),
    lat: coordinate(90),
    lng: coordinate(180),
    region: z.string().min(1, 'errors.required'),
    city: z.string().trim().min(2, 'errors.required').max(100, 'errors.tooLong'),
    directions: optionalText(1000),
  })
  .superRefine((place, ctx) => {
    if ((place.lat === null) !== (place.lng === null)) {
      ctx.addIssue({ code: 'custom', path: [place.lat === null ? 'lat' : 'lng'], message: 'errors.coordsInvalid' });
    }
  })
  .transform((place) => {
    const fromLink = place.lat === null ? coordsFromMapsUrl(place.mapsUrl) : null;
    const lat = place.lat ?? fromLink?.lat ?? null;
    const lng = place.lng ?? fromLink?.lng ?? null;
    return { ...place, lat, lng, coordsMissing: lat === null || lng === null };
  });

// ---------------------------------------------------------------------------------------------
// Goods
// ---------------------------------------------------------------------------------------------

export const goodsSchema = z
  .object({
    description: z.string().trim().min(3, 'errors.descriptionTooShort').max(1000, 'errors.tooLong'),
    cargoCategory: z.string().min(1, 'errors.chooseOne'),
    weight: requiredNumber(MAX_WEIGHT_KG),
    weightUnit: z.enum(['kg', 't']),
    length: optionalCentimetres(10_000),
    width: optionalCentimetres(10_000),
    height: optionalCentimetres(10_000),
    quantity: requiredNumber(100_000, { integer: true }),
  })
  .transform((goods, ctx) => {
    const weightKg = Math.round((goods.weightUnit === 't' ? goods.weight * 1000 : goods.weight) * 100) / 100;
    if (weightKg > MAX_WEIGHT_KG) {
      ctx.addIssue({ code: 'custom', path: ['weight'], message: 'errors.tooLarge' });
      return z.NEVER;
    }
    return { ...goods, weightKg };
  });

// ---------------------------------------------------------------------------------------------
// Schedule (D-18)
// ---------------------------------------------------------------------------------------------

/** Earliest allowed collection date (YYYY-MM-DD, Ethiopian time, UTC+3) for a lead time in hours. */
export function earliestCollectionDate(leadHours: number, now = new Date()): string {
  return new Date(now.getTime() + leadHours * 3_600_000 + 3 * 3_600_000).toISOString().slice(0, 10);
}

export const scheduleSchema = (leadHours: number, now = new Date()) =>
  z.object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'errors.required')
      .refine((d) => d >= earliestCollectionDate(leadHours, now), 'errors.dateTooSoon'),
    window: z.enum(PREFERRED_WINDOWS, 'errors.chooseOne'),
    handlingNotes: optionalText(1000),
  });

export type GoodsValues = z.output<typeof goodsSchema>;
export type PlaceValues = z.output<typeof placeSchema>;
export type ScheduleValues = z.output<ReturnType<typeof scheduleSchema>>;

/** The JSON body customer_submit_shipment() expects. */
export function shipmentPayload(goods: GoodsValues, pickup: PlaceValues, delivery: PlaceValues, schedule: ScheduleValues) {
  return {
    goods_description: goods.description,
    cargo_category: goods.cargoCategory,
    weight_kg: goods.weightKg,
    length_cm: goods.length,
    width_cm: goods.width,
    height_cm: goods.height,
    quantity: goods.quantity,
    handling_notes: schedule.handlingNotes,
    pickup_maps_url: pickup.mapsUrl,
    pickup_lat: pickup.lat,
    pickup_lng: pickup.lng,
    pickup_directions: pickup.directions,
    pickup_region: pickup.region,
    pickup_city: pickup.city,
    delivery_maps_url: delivery.mapsUrl,
    delivery_lat: delivery.lat,
    delivery_lng: delivery.lng,
    delivery_directions: delivery.directions,
    delivery_region: delivery.region,
    delivery_city: delivery.city,
    preferred_collection_date: schedule.date,
    preferred_window: schedule.window,
    entitlement_confirmed: true,
  };
}


