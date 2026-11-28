'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';

const FILTERS = ['submitted', 'under_review', 'bidding_open', 'driver_selected', 'all'] as const;
type Filter = (typeof FILTERS)[number];

type Row = {
  id: string;
  reference: string;
  status: string;
  pickup_city: string;
  delivery_city: string;
  weight_kg: number;
  preferred_collection_date: string;
  preferred_window: string;
  coords_missing: boolean;
  created_at: string;
  customer: string;
  bids: number | null;
};

async function fetchQueue(filter: Filter): Promise<Row[]> {
  const supabase = createClient();
  let query = supabase
    .from('shipments')
    .select('id, reference, status, customer_id, pickup_city, delivery_city, weight_kg, preferred_collection_date, preferred_window, coords_missing, created_at')
    .order('created_at', { ascending: filter !== 'all' })
    .limit(200);
  if (filter !== 'all') query = query.eq('status', filter);
  const { data, error } = await query;
  if (error) throw error;
  const shipments = data ?? [];
  const customerIds = [...new Set(shipments.map((s) => s.customer_id as string))];
  const ids = shipments.map((s) => s.id as string);
  const [profiles, jobs] = await Promise.all([
    customerIds.length ? supabase.from('profiles').select('id, full_name').in('id', customerIds) : { data: [] },
    ids.length ? supabase.from('job_posts').select('shipment_id, bids(count)').in('shipment_id', ids) : { data: [] },
  ]);
  const names = new Map((profiles.data ?? []).map((p) => [p.id as string, (p.full_name as string) || '—']));
  const bidCounts = new Map(
    ((jobs.data ?? []) as { shipment_id: string; bids: { count: number }[] }[]).map((j) => [j.shipment_id, j.bids?.[0]?.count ?? 0]),
  );
  return shipments.map((s) => ({
    ...(s as Omit<Row, 'customer' | 'bids'>),
    customer: names.get(s.customer_id as string) ?? '—',
    bids: bidCounts.get(s.id as string) ?? null,
  }));
}

/** Staff: shipment requests by status. The oldest waiting request comes first. Updates live. */
export function ShipmentQueue() {
  const { lang, t } = useT();
  const router = useRouter();
  const params = useSearchParams();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const requested = params.get('status');
  const filter: Filter = (FILTERS as readonly string[]).includes(requested ?? '') ? (requested as Filter) : 'submitted';
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);

  useLiveRefresh(ready ? [{ table: 'shipments' }, { table: 'bids' }] : null, () => setVersion((v) => v + 1));

  useEffect(() => {
    if (!ready) return;
    let active = true;
    fetchQueue(filter).then(
      (next) => {
        if (!active) return;
        setRows(next);
        setFailed(false);
      },
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [ready, filter, version]);

  const locale = lang === 'en' ? 'en-GB' : `${lang}-ET`;
  const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, { dateStyle: 'medium' });

  return (
    <AdminShell active="shipments" title={t('admin.shipments.title')} subtitle={t('admin.shipments.subtitle')} path="/shipments">
      <div role="tablist" aria-label={t('admin.drivers.filter')} className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={f === filter}
            onClick={() => {
              setRows(null);
              router.replace(`/${lang}/admin/shipments${f === 'submitted' ? '' : `?status=${f}`}`);
            }}
            className={`rounded-full px-4 py-1.5 text-sm ${f === filter ? 'bg-coral font-semibold text-navy' : 'border border-white/15 hover:bg-white/10'}`}
          >
            {t(f === 'all' ? 'admin.shipments.all' : `admin.shipments.statuses.${f}`)}
          </button>
        ))}
      </div>

      {failed && <p role="alert" className="mt-6 text-sm text-coral">{t('errors.network')}</p>}
      {!rows && !failed && <p className="mt-6 text-sm text-muted" aria-busy="true">…</p>}
      {rows && rows.length === 0 && <p className="mt-6 text-sm text-muted">{t('admin.shipments.empty')}</p>}
      {rows && rows.length > 0 && (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-white/[0.04] text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{t('admin.shipments.reference')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.shipments.customer')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.shipments.route')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.shipments.weight')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.shipments.collection')}</th>
                <th className="px-4 py-3 font-medium">{filter === 'all' ? t('admin.shipments.status') : t('admin.shipments.bids')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-white/10">
                  <td className="px-4 py-3 font-semibold tabular-nums">{row.reference}</td>
                  <td className="px-4 py-3">{row.customer}</td>
                  <td className="px-4 py-3">
                    {row.pickup_city} → {row.delivery_city}
                    {row.coords_missing && (
                      <span className="ml-2 rounded-full border border-coral px-2 py-0.5 text-xs text-coral">{t('admin.shipments.noCoords')}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{Number(row.weight_kg).toLocaleString()} kg</td>
                  <td className="px-4 py-3">
                    {day(row.preferred_collection_date)} · {t(`request.windows.${row.preferred_window}`)}
                  </td>
                  <td className="px-4 py-3">{filter === 'all' ? t(`admin.shipments.statuses.${row.status}`) : (row.bids ?? '—')}</td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/${lang}/admin/shipments/${row.id}`} className="rounded-full border border-white/20 px-3 py-1.5 font-semibold hover:bg-white/10">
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
