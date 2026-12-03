'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { DataTable, FilterTabs, type Column } from '@/components/app/DataTable';
import { EmptyState, Notice, StatusChip } from '@/components/app/ui';
import { Icon } from '@/components/icons';
import { useAdminSession } from '@/lib/admin-session';
import { useNow } from '@/lib/clock';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useStaffPermissions } from '@/lib/staff-permissions';
import {
  loadWorkSnapshot,
  SHIPMENT_STEPS,
  stepFor,
  VIEW_STATUSES,
  viewOfStatus,
  VIEWS,
  waitedFor,
  waitingFor,
  type StepKey,
  type View,
  type WorkSnapshot,
} from '@/lib/staff-work';
import { createClient } from '@/lib/supabase/client';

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
  updated_at: string;
  customer: string;
  bids: number | null;
};

const BOOKING_STATUSES = Object.values(VIEW_STATUSES).flat();

async function fetchRows(statuses: string[] | null): Promise<Row[]> {
  const supabase = createClient();
  let query = supabase
    .from('shipments')
    .select('id, reference, status, customer_id, pickup_city, delivery_city, weight_kg, preferred_collection_date, preferred_window, coords_missing, created_at, updated_at')
    .order('updated_at', { ascending: true })
    .limit(500);
  if (statuses) query = query.in('status', statuses);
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
  const bidCounts = new Map(((jobs.data ?? []) as { shipment_id: string; bids: { count: number }[] }[]).map((j) => [j.shipment_id, j.bids?.[0]?.count ?? 0]));
  return shipments.map((s) => ({
    ...(s as Omit<Row, 'customer' | 'bids'>),
    customer: names.get(s.customer_id as string) ?? '—',
    bids: bidCounts.get(s.id as string) ?? null,
  }));
}

/**
 * Staff: every booking, grouped by what has to happen next. "All" comes first; "Needs action" holds
 * the bookings waiting on a step this staff member may take (their permissions); then the stages
 * of a booking. Every tab shows its count. A step (?step=verify) or an exact status (?status=paid)
 * narrows the list further, e.g. from the overview's "What needs you now". Oldest waiting first.
 * Updates live as bookings move and bids arrive.
 */
export function ShipmentQueue() {
  const { lang, t } = useT();
  const router = useRouter();
  const params = useSearchParams();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const permissions = useStaffPermissions(ready);
  const now = useNow();

  // The address decides the view: ?view=…, or the view of a ?step=… / ?status=… filter. Default: All.
  const stepParam = params.get('step');
  const step = SHIPMENT_STEPS.find((s) => s.key === stepParam) ?? null;
  const statusParam = params.get('status');
  const status = statusParam && BOOKING_STATUSES.includes(statusParam) ? statusParam : null;
  const viewParam = params.get('view');
  const view: View = (VIEWS as readonly string[]).includes(viewParam ?? '') ? (viewParam as View) : step ? 'action' : status ? viewOfStatus(status) : 'all';

  const [snapshot, setSnapshot] = useState<WorkSnapshot | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);

  useLiveRefresh(ready ? [{ table: 'shipments' }, { table: 'bids' }, { table: 'job_posts' }] : null, () => setVersion((v) => v + 1));

  const mySteps = useMemo(() => SHIPMENT_STEPS.filter((s) => (permissions ?? []).includes(s.perm)), [permissions]);
  // The statuses to load for this view (null = every booking).
  const statuses = useMemo(() => {
    if (status) return [status];
    if (step) return [step.status];
    if (view === 'all') return null;
    if (view === 'action') return mySteps.map((s) => s.status);
    return VIEW_STATUSES[view];
  }, [status, step, view, mySteps]);
  const key = JSON.stringify(statuses);
  const waitForPermissions = view === 'action' && !status && !step && !permissions;

  useEffect(() => {
    if (!ready || waitForPermissions) return;
    let active = true;
    Promise.all([loadWorkSnapshot(), fetchRows(JSON.parse(key) as string[] | null)]).then(
      ([snap, list]) => {
        if (!active) return;
        setSnapshot(snap);
        setRows(list);
        setFailed(false);
      },
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [ready, key, version, waitForPermissions]);

  // Rows waiting on a staff step: bidding counts only once there are bids or bidding has closed.
  const shown = useMemo(() => {
    if (!rows) return null;
    const stepKey = (r: Row) => stepFor(r.status, snapshot?.bidding.get(r.id))?.key;
    if (step) return rows.filter((r) => stepKey(r) === step.key);
    if (view === 'action' && !status) return rows.filter((r) => mySteps.some((s) => s.key === stepKey(r)));
    return rows;
  }, [rows, step, view, status, mySteps, snapshot]);

  // A count on every tab, from the snapshot of all bookings.
  const counts = useMemo(() => {
    if (!snapshot) return null;
    const out = {} as Record<View, number>;
    for (const v of VIEWS) out[v] = 0;
    for (const s of snapshot.shipments) {
      out.all += 1;
      const v = viewOfStatus(s.status);
      if (v !== 'all') out[v] += 1;
      const st = stepFor(s.status, snapshot.bidding.get(s.id));
      if (st && mySteps.some((m) => m.key === st.key)) out.action += 1;
    }
    return out;
  }, [snapshot, mySteps]);

  const go = (next: { view?: View; step?: StepKey | null; status?: string | null }) => {
    const q = new URLSearchParams();
    if (next.view && next.view !== 'all') q.set('view', next.view);
    if (next.step) q.set('step', next.step);
    if (next.status) q.set('status', next.status);
    setRows(null);
    router.replace(`/${lang}/admin/shipments${q.size ? `?${q}` : ''}`, { scroll: false });
  };

  const stepOf = (r: Row) => stepFor(r.status, snapshot?.bidding.get(r.id));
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
          {r.pickup_city} <span className="text-muted">→</span> {r.delivery_city}
          {r.coords_missing && <span className="mt-1 block w-fit whitespace-nowrap rounded-md bg-danger-100 px-1.5 py-0.5 text-xs font-semibold text-danger">{t('admin.shipments.noCoords')}</span>}
        </span>
      ),
    },
    {
      key: 'next',
      header: t('admin.work.nextStep'),
      sortValue: (r) => (stepOf(r) ? 0 : 1),
      cell: (r) => {
        const s = stepOf(r);
        return s ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-ink">
            <Icon name={s.icon} size={15} className="text-brand-600" />
            {t(`admin.work.steps.${s.key}`)}
          </span>
        ) : (
          <span className="whitespace-nowrap text-muted">{t(`admin.work.waiting.${waitingFor(r.status)}`)}</span>
        );
      },
    },
    {
      key: 'waiting',
      header: t('admin.work.inStatus'),
      align: 'right',
      sortValue: (r) => r.updated_at,
      cell: (r) => <span className="num whitespace-nowrap text-ink-2">{now && r.status !== 'settled' ? waitedFor(r.updated_at, now, t) : '—'}</span>,
    },
    { key: 'weight', header: t('admin.shipments.weight'), align: 'right', hideBelow: 'xl', sortValue: (r) => Number(r.weight_kg), cell: (r) => <span className="num whitespace-nowrap text-ink-2">{Number(r.weight_kg).toLocaleString()} kg</span> },
    {
      key: 'collection',
      header: t('admin.shipments.collection'),
      hideBelow: 'xl',
      sortValue: (r) => r.preferred_collection_date,
      cell: (r) => (
        <span className="whitespace-nowrap text-ink-2">
          {formatDay(r.preferred_collection_date, lang)} · {t(`request.windows.${r.preferred_window}`)}
        </span>
      ),
    },
    { key: 'created', header: t('admin.lists.received'), hideBelow: '2xl', sortValue: (r) => r.created_at, cell: (r) => <span className="whitespace-nowrap text-muted">{formatDay(r.created_at, lang)}</span> },
    { key: 'bids', header: t('admin.shipments.bids'), align: 'right', hideBelow: '2xl', sortValue: (r) => r.bids ?? -1, cell: (r) => <span className="num text-ink-2">{r.bids ?? '—'}</span> },
    {
      key: 'status',
      header: t('admin.shipments.status'),
      mobile: 'badge',
      sortValue: (r) => r.status,
      cell: (r) => <StatusChip status={r.status}>{t(`admin.shipments.statuses.${r.status}`)}</StatusChip>,
    },
  ];

  const narrowed = step ? t(`admin.work.steps.${step.key}`) : status ? t(`admin.shipments.statuses.${status}`) : null;
  return (
    <AdminShell active={view === 'bidding' && !step && !status ? 'jobs' : 'shipments'} title={t('admin.shipments.title')} subtitle={t('admin.shipments.subtitle')}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      <DataTable
        key={`${view}-${step?.key ?? ''}-${status ?? ''}`}
        label={t('admin.shipments.title')}
        toolbar={
          <div className="mr-auto grid min-w-0 max-w-full gap-2">
            <FilterTabs
              label={t('admin.shipments.viewsLabel')}
              value={view}
              onChange={(v) => go({ view: v })}
              options={VIEWS.map((v) => ({ key: v, label: t(`admin.shipments.views.${v}`), count: counts?.[v] }))}
            />
            {narrowed && (
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                {t('admin.shipments.narrowedTo')}
                <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 py-0.5 pl-2 pr-1 font-semibold text-brand-700">
                  {narrowed}
                  <button
                    type="button"
                    onClick={() => go({ view })}
                    aria-label={t('admin.shipments.clearFilter')}
                    className="grid h-5 w-5 place-items-center rounded text-brand-700 transition-colors hover:bg-brand-100"
                  >
                    <Icon name="x" size={13} strokeWidth={2.5} />
                  </button>
                </span>
              </p>
            )}
          </div>
        }
        rows={shown}
        columns={columns}
        rowKey={(r) => r.id}
        rowHref={href}
        initialSort={view === 'all' || view === 'completed' ? { key: 'created', dir: 'desc' } : { key: 'waiting', dir: 'asc' }}
        empty={
          <EmptyState
            icon={view === 'action' ? 'checkCircle' : 'package'}
            title={t(view === 'action' ? 'admin.shipments.emptyAction' : 'admin.shipments.empty')}
            body={view === 'all' ? undefined : t('admin.shipments.emptyHint')}
            action={
              view !== 'all' ? (
                <button type="button" onClick={() => go({ view: 'all' })} className="text-sm font-semibold text-brand-600 hover:underline">
                  {t('admin.shipments.showAll')}
                </button>
              ) : undefined
            }
          />
        }
      />
    </AdminShell>
  );
}
