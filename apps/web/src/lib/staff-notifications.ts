'use client';

import type { IconName } from '@/components/icons';

import { createClient } from './supabase/client';

/*
 * Staff notifications: "work is waiting for you" messages written by the database when a booking
 * reaches a step staff must act on, a driver bids, or a driver sends their registration or a new
 * document (migration 20261203100000). Each goes only to staff holding the permission for that step,
 * never to the person who acted. Row security returns only the signed-in person's own rows, and
 * they may only mark them as read. Payloads hold at most a reference, a job code or a status; the
 * subject (a booking or a driver) is an id, used for the link.
 */

export type StaffNotification = {
  id: string;
  type: string;
  i18n_key: string;
  params: { reference?: string; job_code?: string; status?: string };
  read_at: string | null;
  created_at: string;
  subject_type: 'shipment' | 'driver' | null;
  subject_id: string | null;
};

const COLUMNS = 'id, type, i18n_key, params, read_at, created_at, subject_type, subject_id';

export async function loadStaffNotifications(limit: number): Promise<StaffNotification[]> {
  const { data, error } = await createClient().from('notifications').select(COLUMNS).order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []) as StaffNotification[];
}

export async function countUnreadNotifications(): Promise<number> {
  const { count, error } = await createClient().from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

export async function markNotificationRead(id: string): Promise<void> {
  await createClient().from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).is('read_at', null);
}

export async function markAllNotificationsRead(): Promise<void> {
  await createClient().from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
}

/** Where a notification leads: the booking's staff page, or the driver's review page. */
export function staffNotificationHref(lang: string, n: StaffNotification): string | null {
  if (n.subject_type === 'shipment' && n.subject_id) return `/${lang}/admin/shipments/${n.subject_id}`;
  if (n.subject_type === 'driver' && n.subject_id) return `/${lang}/admin/drivers/${n.subject_id}`;
  return null;
}

/** For a notification without a subject (older rows): the booking with its reference, if any. */
export async function shipmentIdByReference(reference: string): Promise<string | null> {
  const { data } = await createClient().from('shipments').select('id').eq('reference', reference).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

const ICONS: Record<string, IconName> = {
  'notify.staff.requestSubmitted': 'package',
  'notify.staff.readyToPublish': 'route',
  'notify.staff.quoteToSend': 'file',
  'notify.staff.paymentToVerify': 'card',
  'notify.staff.advanceToPay': 'wallet',
  'notify.staff.deliveryToConfirm': 'checkCircle',
  'notify.staff.balanceToPay': 'wallet',
  'notify.staff.newBid': 'users',
  'notify.staff.driverToReview': 'truck',
  'notify.staff.documentToReview': 'file',
};

export const staffNotificationIcon = (n: StaffNotification): IconName => ICONS[n.i18n_key] ?? 'bell';
