'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { DataTable, FilterTabs, type Column } from '@/components/app/DataTable';
import { EmptyState, Notice, StatusChip } from '@/components/app/ui';
import { useAdminSession } from '@/lib/admin-session';
import { formatDay } from '@/lib/format';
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

  const href = (row: Row) => `/${lang}/admin/shipments/${row.id}`;
  const columns: Column<Row>[] = [
    {
      key: 'reference',
      header: t('admin.shipments.reference'),
      mobile: 'title',
      sortValue: (r) => r.reference,
      cell: (r) => (
        <Link href={href(r)} className="num whitespace-nowrap font-semibold text-ink hover:text-brand-600">
          {r.reference}
        </Link>
      ),
    },
    { key: 'customer', header: t('admin.shipments.customer'), sortValue: (r) => r.customer, cell: (r) => <span className="whitespace-nowrap text-ink-2">{r.customer}</span> },
    {
      key: 'route',
      header: t('admin.shipments.route'),
      sortValue: (r) => `${r.pickup_city} ${r.delivery_city}`,
      cell: (r) => (
        <span className="text-ink-2">
          {r.pickup_city} <span className="text-brand-500">→</span> {r.delivery_city}
          {r.coords_missing && <span className="mt-1 block w-fit whitespace-nowrap rounded-full bg-danger-100 px-2 py-0.5 text-xs font-semibold text-danger">{t('admin.shipments.noCoords')}</span>}
        </span>
      ),
    },
    { key: 'weight', header: t('admin.shipments.weight'), align: 'right', sortValue: (r) => Number(r.weight_kg), cell: (r) => <span className="num whitespace-nowrap text-ink-2">{Number(r.weight_kg).toLocaleString()} kg</span> },
    {
      key: 'collection',
      header: t('admin.shipments.collection'),
      sortValue: (r) => r.preferred_collection_date,
      cell: (r) => (
        <span className="whitespace-nowrap text-ink-2">
          {formatDay(r.preferred_collection_date, lang)} · {t(`request.windows.${r.preferred_window}`)}
        </span>
      ),
    },
    { key: 'created', header: t('admin.lists.received'), hideBelow: '2xl', sortValue: (r) => r.created_at, cell: (r) => <span className="whitespace-nowrap text-muted">{formatDay(r.created_at, lang)}</span> },
    { key: 'bids', header: t('admin.shipments.bids'), align: 'right', sortValue: (r) => r.bids ?? -1, cell: (r) => <span className="num text-ink-2">{r.bids ?? '—'}</span> },
    {
      key: 'status',
      header: t('admin.shipments.status'),
      mobile: 'badge',
      sortValue: (r) => r.status,
      cell: (r) => <StatusChip status={r.status}>{t(`admin.shipments.statuses.${r.status}`)}</StatusChip>,
    },
  ];

  return (
    <AdminShell active={filter === 'bidding_open' ? 'jobs' : 'shipments'} title={t('admin.shipments.title')} subtitle={t('admin.shipments.subtitle')} path="/shipments">
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      <DataTable
        key={filter}
        label={t('admin.shipments.title')}
        toolbar={
          <div className="mr-auto max-w-full">
            <FilterTabs
              label={t('admin.drivers.filter')}
              value={filter}
              onChange={(f) => {
                setRows(null);
                router.replace(`/${lang}/admin/shipments${f === 'submitted' ? '' : `?status=${f}`}`);
              }}
              options={FILTERS.map((f) => ({ key: f, label: t(f === 'all' ? 'admin.shipments.all' : `admin.shipments.statuses.${f}`) }))}
            />
          </div>
        }
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        rowHref={href}
        initialSort={{ key: 'created', dir: filter === 'all' ? 'desc' : 'asc' }}
        empty={<EmptyState icon="package" title={t('admin.shipments.empty')} />}
      />
    </AdminShell>
  );
}
