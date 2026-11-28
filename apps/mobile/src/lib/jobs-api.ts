import type { BidStatus, JobStatus, PreferredWindow } from '@freight/shared';

import { getSupabase } from './supabase';

/** What a driver sees of a job: area-level only (no customer, address, coordinates or photos). */
export type Job = {
  id: string;
  job_code: string;
  goods_summary: string;
  cargo_category: string;
  weight_kg: number;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  quantity: number;
  required_vehicle_category: string | null;
  pickup_region: string;
  pickup_city: string;
  delivery_region: string;
  delivery_city: string;
  approx_distance_km: number | null;
  collection_date: string;
  collection_window: PreferredWindow;
  bid_deadline: string;
  status: JobStatus;
};

export type MyBid = {
  id: string;
  job_post_id: string;
  price_santim: number;
  available_from: string;
  note: string | null;
  status: BidStatus;
  created_at: string;
};

export type OwnVehicle = { id: string; category_code: string; plate_number: string; capacity_kg: number; status: string };

const JOB_COLUMNS =
  'id, job_code, goods_summary, cargo_category, weight_kg, length_cm, width_cm, height_cm, quantity, required_vehicle_category, pickup_region, pickup_city, delivery_region, delivery_city, approx_distance_km, collection_date, collection_window, bid_deadline, status';

/** The job board: open jobs this driver qualifies for (the database decides), soonest deadline first. */
export async function loadJobBoard(): Promise<{ jobs: Job[]; bidJobIds: Set<string> }> {
  const supabase = getSupabase();
  const [jobs, bids] = await Promise.all([
    supabase.from('job_posts').select(JOB_COLUMNS).eq('status', 'open').gt('bid_deadline', new Date().toISOString()).order('bid_deadline'),
    supabase.from('bids').select('job_post_id').neq('status', 'withdrawn'),
  ]);
  const error = jobs.error ?? bids.error;
  if (error) throw error;
  return { jobs: (jobs.data ?? []) as Job[], bidJobIds: new Set((bids.data ?? []).map((b) => b.job_post_id as string)) };
}

export async function loadJob(id: string): Promise<{ job: Job | null; bid: MyBid | null; vehicles: OwnVehicle[] }> {
  const supabase = getSupabase();
  const [job, bid, vehicles] = await Promise.all([
    supabase.from('job_posts').select(JOB_COLUMNS).eq('id', id).maybeSingle(),
    supabase.from('bids').select('id, job_post_id, price_santim, available_from, note, status, created_at').eq('job_post_id', id).neq('status', 'withdrawn').maybeSingle(),
    supabase.from('vehicles').select('id, category_code, plate_number, capacity_kg, status').eq('status', 'approved'),
  ]);
  const error = job.error ?? bid.error ?? vehicles.error;
  if (error) throw error;
  return { job: (job.data as Job) ?? null, bid: (bid.data as MyBid) ?? null, vehicles: (vehicles.data ?? []) as OwnVehicle[] };
}

/** Places a bid. Returns null, or an i18n error key. */
export async function placeBid(values: { jobId: string; vehicleId: string; priceSantim: number; availableFrom: string; note: string | null }): Promise<string | null> {
  const { error } = await getSupabase().from('bids').insert({
    job_post_id: values.jobId,
    vehicle_id: values.vehicleId,
    price_santim: values.priceSantim,
    available_from: values.availableFrom,
    note: values.note,
  });
  if (!error) return null;
  if (error.code === '23505') return 'jobs.errors.alreadyBid';
  if (error.code === '42501') return 'jobs.errors.cannotBid';
  if (error.code === '23514') return 'errors.unknown';
  return 'errors.network';
}

export type BidWithJob = MyBid & { job: Pick<Job, 'job_code' | 'pickup_city' | 'delivery_city' | 'collection_date' | 'collection_window' | 'status'> | null };

/** The driver's own bids, newest first (RLS returns only their own). */
export async function loadMyBids(): Promise<BidWithJob[]> {
  const { data, error } = await getSupabase()
    .from('bids')
    .select('id, job_post_id, price_santim, available_from, note, status, created_at, job:job_posts(job_code, pickup_city, delivery_city, collection_date, collection_window, status)')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as unknown as BidWithJob[];
}

/** Whether the driver may currently see and bid on jobs (approved, documents valid: D-13). */
export async function loadDriverStanding(userId: string): Promise<{ status: string; eligible: boolean }> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('driver_profiles').select('approval_status').eq('user_id', userId).single();
  if (error) throw error;
  return { status: data.approval_status as string, eligible: data.approval_status === 'approved' };
}

export type MyAssignment = {
  id: string;
  status: 'active' | 'completed' | 'cancelled';
  created_at: string;
  job: Pick<Job, 'job_code' | 'pickup_city' | 'delivery_city' | 'collection_date' | 'collection_window'> | null;
  money: { agreed_driver_price_santim: number; advance_santim: number | null; balance_santim: number | null; advance_paid_at: string | null; balance_paid_at: string | null } | null;
};

/** The driver's own assignments with their own amounts only (never the fee or the customer total). */
export async function loadMyAssignments(): Promise<MyAssignment[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('assignments')
    .select('id, status, created_at, job:job_posts(job_code, pickup_city, delivery_city, collection_date, collection_window)')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  const rows = (data ?? []) as unknown as Omit<MyAssignment, 'money'>[];
  const money = await Promise.all(rows.map((a) => supabase.rpc('driver_assignment_money', { p_assignment_id: a.id })));
  return rows.map((a, i) => ({ ...a, money: (money[i].data?.[0] as MyAssignment['money']) ?? null }));
}
