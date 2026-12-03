'use client';

import type { IconName } from '@/components/icons';

import type { StaffPermission } from './staff-permissions';
import { createClient } from './supabase/client';

/*
 * The steps of a booking that wait on staff (ARCHITECTURE.md §4), with the permission each one
 * needs (the same app.has_perm check the RPC makes), and the staff work queues built from them:
 * the overview's "What needs you now" and the shipments list's "Needs action". Read-only: every
 * count comes from rows the signed-in staff member may read (row security), and every action stays
 * an RPC on the booking's own page.
 */

export type StepKey = 'review' | 'publish' | 'choose' | 'quote' | 'verify' | 'advance' | 'delivery' | 'balance';
export type QueueKey = StepKey | 'drivers' | 'documents';

export type ShipmentStep = { key: StepKey; status: string; perm: StaffPermission; icon: IconName };

/** In booking order. `choose` counts only jobs with bids, or whose bidding has closed. */
export const SHIPMENT_STEPS: ShipmentStep[] = [
  { key: 'review', status: 'submitted', perm: 'review_shipments', icon: 'package' },
  { key: 'publish', status: 'under_review', perm: 'manage_jobs', icon: 'route' },
  { key: 'choose', status: 'bidding_open', perm: 'manage_jobs', icon: 'users' },
  { key: 'quote', status: 'driver_selected', perm: 'manage_jobs', icon: 'file' },
  { key: 'verify', status: 'payment_review', perm: 'verify_payments', icon: 'card' },
  { key: 'advance', status: 'paid', perm: 'record_payouts', icon: 'wallet' },
  { key: 'delivery', status: 'delivery_review', perm: 'review_shipments', icon: 'checkCircle' },
  { key: 'balance', status: 'delivered', perm: 'record_payouts', icon: 'wallet' },
];

/** Most urgent first: money already paid and goods waiting come before new paperwork. */
export const QUEUE_ORDER: QueueKey[] = ['verify', 'advance', 'delivery', 'quote', 'choose', 'review', 'publish', 'balance', 'drivers', 'documents'];
export const QUEUE_ICON: Record<QueueKey, IconName> = {
  ...(Object.fromEntries(SHIPMENT_STEPS.map((s) => [s.key, s.icon])) as Record<StepKey, IconName>),
  drivers: 'truck',
  documents: 'file',
};
export const QUEUE_PERM: Record<QueueKey, StaffPermission> = {
  ...(Object.fromEntries(SHIPMENT_STEPS.map((s) => [s.key, s.perm])) as Record<StepKey, StaffPermission>),
  drivers: 'verify_documents',
  documents: 'verify_documents',
};

/** The staff step a booking in this status waits for (null: it waits on the customer or driver, or is done). */
export function stepFor(status: string, bidding?: { bids: number; closed: boolean }): ShipmentStep | null {
  const step = SHIPMENT_STEPS.find((s) => s.status === status) ?? null;
  if (step?.key === 'choose' && !(bidding && (bidding.bids > 0 || bidding.closed))) return null;
  return step;
}

/** Who a booking in this status waits for, when it is not staff: a translation key under admin.work.waiting. */
export function waitingFor(status: string): string {
  switch (status) {
    case 'bidding_open':
      return 'bids';
    case 'quoted':
      return 'customerQuote';
    case 'awaiting_payment':
      return 'customerPay';
    case 'advance_paid':
      return 'collection';
    case 'collected':
      return 'journey';
    case 'in_transit':
      return 'road';
    default:
      return 'done';
  }
}

/** The shipments list's views: "All" first, then the steps staff act on, then the stages of a booking. */
export const VIEWS = ['all', 'action', 'new', 'bidding', 'payment', 'road', 'delivery', 'completed'] as const;
export type View = (typeof VIEWS)[number];
export const VIEW_STATUSES: Record<Exclude<View, 'all' | 'action'>, string[]> = {
  new: ['submitted', 'under_review'],
  bidding: ['bidding_open', 'driver_selected'],
  payment: ['quoted', 'awaiting_payment', 'payment_review', 'paid'],
  road: ['advance_paid', 'collected', 'in_transit'],
  delivery: ['delivery_review'],
  completed: ['delivered', 'settled'],
};
export const viewOfStatus = (status: string): View => (Object.entries(VIEW_STATUSES).find(([, list]) => list.includes(status))?.[0] as View | undefined) ?? 'all';

/** Every booking's status and since when (updated_at moves with each status change), plus the open jobs' bids. */
export type WorkSnapshot = {
  shipments: { id: string; status: string; since: string }[];
  /** Open jobs by booking: submitted bids and whether bidding has closed. */
  bidding: Map<string, { bids: number; closed: boolean }>;
};

export async function loadWorkSnapshot(): Promise<WorkSnapshot> {
  const supabase = createClient();
  const [shipments, jobs] = await Promise.all([
    supabase.from('shipments').select('id, status, updated_at').limit(10000),
    supabase.from('job_posts').select('id, shipment_id, bid_deadline').eq('status', 'open').limit(2000),
  ]);
  if (shipments.error) throw shipments.error;
  if (jobs.error) throw jobs.error;
  const open = (jobs.data ?? []) as { id: string; shipment_id: string; bid_deadline: string }[];
  const counts = new Map<string, number>();
  if (open.length) {
    const { data, error } = await supabase.from('bids').select('job_post_id').eq('status', 'submitted').in('job_post_id', open.map((j) => j.id));
    if (error) throw error;
    for (const b of data ?? []) counts.set(b.job_post_id as string, (counts.get(b.job_post_id as string) ?? 0) + 1);
  }
  const now = Date.now();
  return {
    shipments: (shipments.data ?? []).map((s) => ({ id: s.id as string, status: s.status as string, since: s.updated_at as string })),
    bidding: new Map(open.map((j) => [j.shipment_id, { bids: counts.get(j.id) ?? 0, closed: new Date(j.bid_deadline).getTime() <= now }])),
  };
}

export type Queue = { key: QueueKey; count: number; oldest: string | null };

/** The queues this staff member can act on (their permissions), counted from a snapshot. */
export function shipmentQueues(snapshot: WorkSnapshot, permissions: StaffPermission[]): Queue[] {
  const queues = new Map<StepKey, Queue>();
  for (const step of SHIPMENT_STEPS) if (permissions.includes(step.perm)) queues.set(step.key, { key: step.key, count: 0, oldest: null });
  for (const s of snapshot.shipments) {
    const step = stepFor(s.status, snapshot.bidding.get(s.id));
    const queue = step && queues.get(step.key);
    if (!queue) continue;
    queue.count += 1;
    if (!queue.oldest || s.since < queue.oldest) queue.oldest = s.since;
  }
  return [...queues.values()];
}

/** Driver registrations waiting for review, and new documents from approved drivers. */
export async function loadDriverQueues(): Promise<Queue[]> {
  const supabase = createClient();
  const [pending, approvedDocs] = await Promise.all([
    supabase.from('driver_profiles').select('submitted_at').eq('approval_status', 'pending').limit(5000),
    supabase.from('driver_documents').select('driver_id, created_at').eq('status', 'pending_review').limit(5000),
  ]);
  if (pending.error) throw pending.error;
  if (approvedDocs.error) throw approvedDocs.error;
  const docs = (approvedDocs.data ?? []) as { driver_id: string; created_at: string }[];
  let documents: { created_at: string }[] = [];
  if (docs.length) {
    const { data, error } = await supabase.from('driver_profiles').select('user_id').eq('approval_status', 'approved').in('user_id', [...new Set(docs.map((d) => d.driver_id))]);
    if (error) throw error;
    const approved = new Set((data ?? []).map((d) => d.user_id as string));
    documents = docs.filter((d) => approved.has(d.driver_id));
  }
  const oldest = (dates: (string | null)[]) => dates.filter((d): d is string => !!d).sort()[0] ?? null;
  return [
    { key: 'drivers', count: pending.data?.length ?? 0, oldest: oldest((pending.data ?? []).map((d) => d.submitted_at as string | null)) },
    { key: 'documents', count: documents.length, oldest: oldest(documents.map((d) => d.created_at)) },
  ];
}

/** Where each queue opens: the shipments list filtered to that step, or the drivers list. */
export function queueHref(lang: string, key: QueueKey): string {
  if (key === 'drivers') return `/${lang}/admin/drivers?filter=pending`;
  if (key === 'documents') return `/${lang}/admin/drivers?filter=documents`;
  return `/${lang}/admin/shipments?step=${key}`;
}

/** "5 min", "3 h", "2 d": how long something has waited, in the current language. */
export function waitedFor(since: string, now: number, t: (key: string, params?: Record<string, string | number>) => string): string {
  const minutes = Math.max(1, Math.floor((now - new Date(since).getTime()) / 60_000));
  if (minutes < 60) return t('admin.work.age.minutes', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('admin.work.age.hours', { n: hours });
  return t('admin.work.age.days', { n: Math.floor(hours / 24) });
}
