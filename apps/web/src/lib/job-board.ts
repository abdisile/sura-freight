'use client';

import type { Job } from '@freight/shared/api';

import { createClient } from './supabase/client';

/** A job on the website board: the shared Job fields plus when it was published (for "Newest"). */
export type BoardJob = Job & { published_at: string };

const COLUMNS =
  'id, job_code, goods_summary, cargo_category, weight_kg, length_cm, width_cm, height_cm, quantity, required_vehicle_category, pickup_region, pickup_city, delivery_region, delivery_city, approx_distance_km, collection_date, collection_window, bid_deadline, status, published_at';

/**
 * Open jobs this driver may see (row security decides: approved drivers, fitting vehicle) and which
 * of them they have bid on. Area-level fields only; nothing about the customer.
 */
export async function loadBoard(): Promise<{ jobs: BoardJob[]; bidJobIds: Set<string> }> {
  const supabase = createClient();
  const [jobs, bids] = await Promise.all([
    supabase.from('job_posts').select(COLUMNS).eq('status', 'open').gt('bid_deadline', new Date().toISOString()).order('bid_deadline'),
    supabase.from('bids').select('job_post_id').neq('status', 'withdrawn'),
  ]);
  const error = jobs.error ?? bids.error;
  if (error) throw error;
  return { jobs: (jobs.data ?? []) as BoardJob[], bidJobIds: new Set((bids.data ?? []).map((b) => b.job_post_id as string)) };
}
