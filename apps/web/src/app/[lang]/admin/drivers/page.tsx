'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';

const FILTERS = ['pending', 'changes_requested', 'approved', 'suspended', 'rejected', 'draft'] as const;
type Filter = (typeof FILTERS)[number];

type Row = {
  user_id: string;
  approval_status: Filter;
  submitted_at: string | null;
  reviewed_at: string | null;
  name: string;
  phone: string | null;
  vehicle: string | null;
};

/** Staff: drivers by approval status, oldest submission first so nobody waits too long. */
export default function AdminDriversPage() {
  const { lang, t } = useT();
  const session = useAdminSession();
  const [filter, setFilter] = useState<Filter>('pending');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Bumped by live updates: new submissions and decisions by other staff appear without reloading.
  const [version, setVersion] = useState(0);
  useLiveRefresh(session.status === 'ready' ? [{ table: 'driver_profiles' }, { table: 'vehicles' }] : null, () =>
    setVersion((v) => v + 1),
  );

  useEffect(() => {
    if (session.status !== 'ready') return;
    let active = true;
    (async () => {
      const supabase = createClient();
      const { data: drivers, error } = await supabase
        .from('driver_profiles')
        .select('user_id, approval_status, submitted_at, reviewed_at')
        .eq('approval_status', filter)
        .order('submitted_at', { ascending: true, nullsFirst: false })
        .limit(200);
      if (error) throw error;
      const ids = (drivers ?? []).map((d) => d.user_id as string);
      const [profiles, vehicles] = ids.length
        ? await Promise.all([
            supabase.from('profiles').select('id, full_name, phone').in('id', ids),
            supabase.from('vehicles').select('driver_id, category_code, plate_number').in('driver_id', ids),
          ])
        : [{ data: [] }, { data: [] }];
      const byId = new Map((profiles.data ?? []).map((p) => [p.id as string, p]));
      const vehicleBy = new Map((vehicles.data ?? []).map((v) => [v.driver_id as string, v]));
      if (!active) return;
      setRows(
        (drivers ?? []).map((d) => {
          const p = byId.get(d.user_id as string);
          const v = vehicleBy.get(d.user_id as string);
          return {
            ...(d as Omit<Row, 'name' | 'phone' | 'vehicle'>),
            name: (p?.full_name as string) || '—',
            phone: (p?.phone as string) ?? null,
            vehicle: v ? `${t(`vehicleCategory.${v.category_code}`)} · ${v.plate_number}` : null,
          };
        }),
      );
      setFailed(false);
    })().catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [session.status, filter, t, version]);

  const formatDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(lang === 'en' ? 'en-GB' : `${lang}-ET`, { dateStyle: 'medium' }) : '—');

  return (
    <AdminShell active="drivers" title={t('admin.drivers.title')} subtitle={t('admin.drivers.subtitle')} path="/drivers">
      <div role="tablist" aria-label={t('admin.drivers.filter')} className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={f === filter}
            onClick={() => {
              setRows(null);
              setFilter(f);
            }}
            className={`rounded-full px-4 py-1.5 text-sm ${f === filter ? 'bg-coral font-semibold text-navy' : 'border border-white/15 hover:bg-white/10'}`}
          >
            {t(`admin.drivers.statuses.${f}`)}
          </button>
        ))}
      </div>

      {failed && <p role="alert" className="mt-6 text-sm text-coral">{t('errors.network')}</p>}
      {!rows && !failed && <p className="mt-6 text-sm text-muted" aria-busy="true">…</p>}
      {rows && rows.length === 0 && <p className="mt-6 text-sm text-muted">{t('admin.drivers.empty')}</p>}
      {rows && rows.length > 0 && (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-white/[0.04] text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{t('admin.drivers.name')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.drivers.phone')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.drivers.vehicle')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.drivers.submitted')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.user_id} className="border-t border-white/10">
                  <td className="px-4 py-3 font-semibold">{row.name}</td>
                  <td className="px-4 py-3 tabular-nums">{row.phone ?? '—'}</td>
                  <td className="px-4 py-3">{row.vehicle ?? '—'}</td>
                  <td className="px-4 py-3">{formatDate(row.submitted_at)}</td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/${lang}/admin/drivers/${row.user_id}`} className="rounded-full border border-white/20 px-3 py-1.5 font-semibold hover:bg-white/10">
                      {t('admin.drivers.open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminShell>
  );
}
