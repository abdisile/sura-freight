import type { BookingStatus, PreferredWindow } from '@freight/shared';

import { getSupabase } from './supabase';

export type FormOptions = { categories: string[]; regions: string[]; minLeadHours: number };

/** Lookups for the request form. Restricted cargo categories are not offered (D-19). */
export async function loadFormOptions(): Promise<FormOptions> {
  const supabase = getSupabase();
  const [categories, regions, lead] = await Promise.all([
    supabase.from('cargo_categories').select('code').eq('allowed', true).order('sort_order'),
    supabase.from('regions').select('code').order('sort_order'),
    supabase.from('app_settings').select('value').eq('key', 'shipments.min_lead_hours').maybeSingle(),
  ]);
  const error = categories.error ?? regions.error ?? lead.error;
  if (error) throw error;
  return {
    categories: (categories.data ?? []).map((c) => c.code as string),
    regions: (regions.data ?? []).map((r) => r.code as string),
    minLeadHours: Number(lead.data?.value ?? 24),
  };
}

/** Creates the request. Returns its id and reference, or an i18n error key. */
export async function submitShipment(payload: Record<string, unknown>): Promise<{ id: string; reference: string } | { errorKey: string }> {
  const { data, error } = await getSupabase().rpc('customer_submit_shipment', { p: payload });
  if (!error && data?.[0]) return data[0] as { id: string; reference: string };
  switch (error?.hint) {
    case 'date_too_soon':
      return { errorKey: 'errors.dateTooSoon' };
    case 'cargo_not_allowed':
      return { errorKey: 'request.errors.cargoNotAllowed' };
    case 'invalid_maps_url':
      return { errorKey: 'errors.urlInvalid' };
    case 'entitlement_required':
      return { errorKey: 'request.errors.entitlement' };
  }
  return { errorKey: error?.code === '23514' || error?.code === '22P02' ? 'errors.unknown' : 'errors.network' };
}

export type BookingSummary = {
  id: string;
  reference: string;
  status: BookingStatus;
  pickup_city: string;
  delivery_city: string;
  preferred_collection_date: string;
  preferred_window: PreferredWindow;
  created_at: string;
};

/** The customer's own requests, newest first (RLS returns only theirs). */
export async function loadBookings(): Promise<BookingSummary[]> {
  const { data, error } = await getSupabase()
    .from('shipments')
    .select('id, reference, status, pickup_city, delivery_city, preferred_collection_date, preferred_window, created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as BookingSummary[];
}

export type BookingDetail = BookingSummary & {
  goods_description: string;
  cargo_category: string;
  weight_kg: number;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  quantity: number;
  handling_notes: string | null;
  pickup_region: string;
  pickup_directions: string | null;
  delivery_region: string;
  delivery_directions: string | null;
  coords_missing: boolean;
  timeline: { status: BookingStatus; at: string }[];
  photos: number;
  receipts: number;
};

export async function loadBooking(id: string): Promise<BookingDetail> {
  const supabase = getSupabase();
  const [shipment, timeline, files] = await Promise.all([
    supabase
      .from('shipments')
      .select(
        'id, reference, status, pickup_city, delivery_city, preferred_collection_date, preferred_window, created_at, goods_description, cargo_category, weight_kg, length_cm, width_cm, height_cm, quantity, handling_notes, pickup_region, pickup_directions, delivery_region, delivery_directions, coords_missing',
      )
      .eq('id', id)
      .single(),
    supabase.rpc('customer_booking_timeline', { p_shipment_id: id }),
    supabase.from('shipment_files').select('kind').eq('shipment_id', id),
  ]);
  const error = shipment.error ?? timeline.error ?? files.error;
  if (error) throw error;
  const kinds = (files.data ?? []).map((f) => f.kind as string);
  return {
    ...(shipment.data as Omit<BookingDetail, 'timeline' | 'photos' | 'receipts'>),
    timeline: (timeline.data ?? []) as BookingDetail['timeline'],
    photos: kinds.filter((k) => k === 'goods_photo').length,
    receipts: kinds.filter((k) => k === 'goods_receipt').length,
  };
}
