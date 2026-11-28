import { getSupabase } from './supabase';

/** In-app notification. params hold only a booking reference, a job code or a status name. */
export type AppNotification = {
  id: string;
  type: string;
  i18n_key: string;
  params: { reference?: string; job_code?: string; status?: string };
  read_at: string | null;
  created_at: string;
};

export async function loadNotifications(): Promise<AppNotification[]> {
  const { data, error } = await getSupabase()
    .from('notifications')
    .select('id, type, i18n_key, params, read_at, created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as AppNotification[];
}

export async function unreadCount(): Promise<number> {
  const { count, error } = await getSupabase().from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

export async function markAllRead(): Promise<void> {
  await getSupabase().from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
}

/** The customer's own booking with this reference (RLS returns only their own). */
export async function bookingIdByReference(reference: string): Promise<string | null> {
  const { data } = await getSupabase().from('shipments').select('id').eq('reference', reference).maybeSingle();
  return (data?.id as string) ?? null;
}
