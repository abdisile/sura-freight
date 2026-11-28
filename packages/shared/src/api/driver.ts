// Shared data access for the website and the apps (moved from apps/mobile/src/lib). Every query
// runs as the signed-in user, so Row Level Security decides what comes back.
import { fallbackErrorKey } from '../errors';
import type { DriverApprovalStatus } from '../drivers';
import type { DriverDocumentType } from '../uploads';
import { DRIVER_DOCUMENT_TYPES } from '../uploads';
import { todayIso } from '../drivers';

import { db } from './client';

export type DriverProfile = {
  user_id: string;
  approval_status: DriverApprovalStatus;
  licence_number: string | null;
  licence_expiry: string | null;
  driving_experience_years: number | null;
  freight_experience: string | null;
  familiar_regions: string[];
  familiar_routes: string | null;
  emergency_contact_name: string | null;
  emergency_contact_relationship: string | null;
  emergency_contact_phone: string | null;
  review_note: string | null;
};

export type Vehicle = {
  id: string;
  category_code: string;
  brand: string;
  model: string;
  plate_number: string;
  capacity_kg: number;
  cargo_length_cm: number | null;
  cargo_width_cm: number | null;
  cargo_height_cm: number | null;
  odometer: number;
  odometer_unit: 'km' | 'mi';
  status: 'pending' | 'approved' | 'rejected';
};

export type DriverDocument = {
  id: string;
  doc_type: DriverDocumentType;
  status: 'pending_scan' | 'pending_review' | 'approved' | 'rejected';
  expiry_date: string | null;
  review_note: string | null;
  created_at: string;
};

export type Documents = {
  /** Types the server currently requires (settings), in display order. */
  required: DriverDocumentType[];
  /** Newest upload of each type. */
  latest: Partial<Record<DriverDocumentType, DriverDocument>>;
};

export type Registration = {
  profile: DriverProfile;
  vehicle: Vehicle | null;
  documents: Documents;
  regions: string[];
  categories: string[];
};

/** Loads the driver's own documents (RLS returns only their rows) and the required types. */
export async function loadDocuments(userId: string): Promise<Documents> {
  const supabase = db();
  const [required, rows] = await Promise.all([
    supabase.rpc('driver_required_documents'),
    supabase
      .from('driver_documents')
      .select('id, doc_type, status, expiry_date, review_note, created_at')
      .eq('driver_id', userId)
      .order('created_at', { ascending: false }),
  ]);
  const error = required.error ?? rows.error;
  if (error) throw error;
  const latest: Documents['latest'] = {};
  for (const row of (rows.data ?? []) as DriverDocument[]) latest[row.doc_type] ??= row;
  const requiredSet = new Set((required.data ?? []) as string[]);
  return { required: DRIVER_DOCUMENT_TYPES.filter((t) => requiredSet.has(t)), latest };
}

export const documentExpired = (doc: DriverDocument) => !!doc.expiry_date && doc.expiry_date <= todayIso();

/** Counts towards the registration: uploaded, not rejected, not expired (same rule as the server). */
export const documentUsable = (doc: DriverDocument | undefined) => !!doc && doc.status !== 'rejected' && !documentExpired(doc);

export const documentsComplete = (docs: Documents) => docs.required.every((t) => documentUsable(docs.latest[t]));

/** Loads the signed-in driver's own registration. RLS only returns their own rows. */
export async function loadRegistration(userId: string): Promise<Registration> {
  const supabase = db();
  const [profile, vehicle, regions, categories, documents] = await Promise.all([
    supabase.from('driver_profiles').select('*').eq('user_id', userId).single(),
    supabase.from('vehicles').select('*').eq('driver_id', userId).order('created_at').limit(1).maybeSingle(),
    supabase.from('regions').select('code').order('sort_order'),
    supabase.from('vehicle_categories').select('code').order('sort_order'),
    loadDocuments(userId),
  ]);
  const error = profile.error ?? vehicle.error ?? regions.error ?? categories.error;
  if (error) throw error;
  return {
    profile: profile.data as DriverProfile,
    vehicle: (vehicle.data as Vehicle | null) ?? null,
    documents,
    regions: (regions.data ?? []).map((r) => r.code as string),
    categories: (categories.data ?? []).map((c) => c.code as string),
  };
}

export const canEdit = (status: DriverApprovalStatus) => status === 'draft' || status === 'changes_requested';

export function detailsComplete(p: DriverProfile): boolean {
  return Boolean(
    p.licence_number &&
      p.licence_expiry &&
      p.licence_expiry > todayIso() &&
      p.driving_experience_years !== null &&
      p.familiar_regions.length > 0 &&
      p.emergency_contact_name &&
      p.emergency_contact_phone,
  );
}

/** Saves the driver's details. Returns an i18n error key, or null on success. */
export async function saveDetails(userId: string, values: Partial<DriverProfile>): Promise<string | null> {
  const { data, error } = await db().from('driver_profiles').update(values).eq('user_id', userId).select('user_id');
  if (error) return fallbackErrorKey(error);
  // No row updated: details are locked (submitted for review).
  return data.length ? null : 'driver.details.locked';
}

/** Creates or updates the driver's vehicle. Returns an i18n error key, or null on success. */
export async function saveVehicle(userId: string, existingId: string | null, values: Omit<Vehicle, 'id' | 'status'>): Promise<string | null> {
  const supabase = db();
  const { data, error } = existingId
    ? await supabase.from('vehicles').update(values).eq('id', existingId).select('id')
    : await supabase.from('vehicles').insert({ ...values, driver_id: userId }).select('id');
  if (error) {
    if (error.code === '23505') return 'errors.plateTaken';
    if (error.code === '23514' || error.code === '42501') return 'driver.details.locked';
    return fallbackErrorKey(error);
  }
  return data.length ? null : 'driver.details.locked';
}

/** Submits for review. Returns null, or { key, items } describing what is missing. */
export async function submitForReview(): Promise<{ key: string; items?: string[] } | null> {
  const { error } = await db().rpc('driver_submit_for_review');
  if (!error) return null;
  if (error.hint === 'incomplete') return { key: 'driver.incomplete', items: (error.details ?? '').split(',').filter(Boolean) };
  if (error.hint === 'already_submitted') return { key: 'driver.submitted' };
  return { key: fallbackErrorKey(error) };
}
