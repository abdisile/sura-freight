// Shared data access for the website and the apps (moved from apps/mobile/src/lib). Every query
// runs as the signed-in user, so Row Level Security decides what comes back.
import { fallbackErrorKey } from '../errors';
import { retryOnNetwork } from '../retry';
import type { BookingStatus, PreferredWindow } from '../shipments';

import { db } from './client';

export type FormOptions = { categories: string[]; regions: string[]; minLeadHours: number };

/** Lookups for the request form. Restricted cargo categories are not offered (D-19). */
export async function loadFormOptions(): Promise<FormOptions> {
  const supabase = db();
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

/**
 * Creates the request. Returns its id and reference, or an i18n error key. clientKey is chosen once
 * per form: if the answer is lost on a weak connection, sending again (automatically or by pressing
 * Send) returns the same booking instead of creating a second one (M7.6).
 */
export async function submitShipment(
  payload: Record<string, unknown>,
  clientKey?: string,
): Promise<{ id: string; reference: string } | { errorKey: string }> {
  const send = () => db().rpc('customer_submit_shipment', { p: clientKey ? { ...payload, client_key: clientKey } : payload });
  const { data, error } = clientKey ? await retryOnNetwork(send) : await send();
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
  return { errorKey: fallbackErrorKey(error) };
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
  const { data, error } = await db()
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
  last_location_at: string | null;
  timeline: { status: BookingStatus; at: string }[];
  photos: number;
  receipts: number;
};

export async function loadBooking(id: string): Promise<BookingDetail> {
  const supabase = db();
  const [shipment, timeline, files] = await Promise.all([
    supabase
      .from('shipments')
      .select(
        'id, reference, status, pickup_city, delivery_city, preferred_collection_date, preferred_window, created_at, goods_description, cargo_category, weight_kg, length_cm, width_cm, height_cm, quantity, handling_notes, pickup_region, pickup_directions, delivery_region, delivery_directions, coords_missing, last_location_at',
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

// ---------------------------------------------------------------------------------------------
// Money (M5). Customers only ever see the total (D-31).
// ---------------------------------------------------------------------------------------------

export type Quote = { id: string; total_santim: number; status: 'sent' | 'accepted' | 'declined' | 'expired' | 'superseded'; sent_at: string; expires_at: string | null };
export type PaymentAccount = { id: string; method: 'bank_transfer' | 'mobile_money'; provider: string; account_name: string; account_number: string; instructions: Record<string, string> };
export type CustomerPayment = {
  id: string;
  method: 'bank_transfer' | 'mobile_money';
  transaction_ref: string;
  amount_claimed_santim: number;
  paid_on: string;
  status: 'submitted' | 'verified' | 'rejected';
  rejection_reason: string | null;
  created_at: string;
};

export async function loadMoney(shipmentId: string): Promise<{ quote: Quote | null; accounts: PaymentAccount[]; payments: CustomerPayment[] }> {
  const supabase = db();
  const [quotes, accounts, payments] = await Promise.all([
    supabase.from('quotes').select('id, total_santim, status, sent_at, expires_at').eq('shipment_id', shipmentId).in('status', ['sent', 'accepted']).order('sent_at', { ascending: false }).limit(1),
    supabase.from('payment_accounts').select('id, method, provider, account_name, account_number, instructions').eq('active', true).order('sort_order'),
    supabase.rpc('customer_payments', { p_shipment_id: shipmentId }),
  ]);
  const error = quotes.error ?? accounts.error ?? payments.error;
  if (error) throw error;
  return {
    quote: ((quotes.data ?? [])[0] as Quote) ?? null,
    accounts: (accounts.data ?? []) as PaymentAccount[],
    payments: (payments.data ?? []) as CustomerPayment[],
  };
}

/** Returns null, or an i18n error key. */
export async function acceptQuote(quoteId: string): Promise<string | null> {
  const { error } = await db().rpc('customer_accept_quote', { p_quote_id: quoteId });
  if (!error) return null;
  if (error.hint === 'quote_expired') return 'money.errors.quoteExpired';
  if (error.hint === 'quote_not_open') return 'money.errors.quoteNotOpen';
  return fallbackErrorKey(error);
}

/** Submits the payment details after the proof is uploaded. Returns null, or an i18n error key. */
export async function submitPayment(shipmentId: string, p: {
  method: string;
  payment_account_id: string | null;
  transaction_ref: string;
  amount_santim: number;
  paid_on: string;
  proof_id: string;
  idempotency_key: string;
}): Promise<string | null> {
  // Safe to repeat: the idempotency key makes a second arrival return the first result.
  const { error } = await retryOnNetwork(() => db().rpc('customer_submit_payment', { p_shipment_id: shipmentId, p }));
  if (!error) return null;
  const known: Record<string, string> = {
    proof_required: 'money.errors.proofRequired',
    txn_required: 'money.errors.txnRequired',
    date_future: 'money.errors.dateFuture',
    invalid_transition: 'money.errors.notAwaiting',
    no_quote: 'money.errors.notAwaiting',
    invalid_account: 'money.errors.accountUnavailable',
  };
  return known[error.hint ?? ''] ?? fallbackErrorKey(error);
}
