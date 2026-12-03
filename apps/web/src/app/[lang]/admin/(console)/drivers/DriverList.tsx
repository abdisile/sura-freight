'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { DataTable, FilterTabs, type Column } from '@/components/app/DataTable';
import { Avatar, EmptyState, Notice, StatusChip } from '@/components/app/ui';
import { useAdminSession } from '@/lib/admin-session';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';

type Status = 'pending' | 'changes_requested' | 'approved' | 'suspended' | 'rejected' | 'draft';
/** Approval statuses, plus approved drivers with a new document to check. */
const FILTERS = ['pending', 'documents', 'changes_requested', 'approved', 'suspended', 'rejected', 'draft'] as const;
type Filter = (typeof FILTERS)[number];

type Row = {
  user_id: string;
  approval_status: Status;
  submitted_at: string | null;
  reviewed_at: string | null;
  name: string;
  phone: string | null;
  vehicle: string | null;
};

/**
 * Staff: drivers by approval status, oldest submission first so nobody waits too long, plus
 * approved drivers who uploaded a new document to check. The filter is in the address
 * (?filter=documents), so the overview can link straight to it. Every tab shows its count.
 */
export function DriverList() {
  const { lang, t } = useT();
  const router = useRouter();
  const params = useSearchParams();
  const session = useAdminSession();
  const requested = params.get('filter');
  const filter: Filter = (FILTERS as readonly string[]).includes(requested ?? '') ? (requested as Filter) : 'pending';
  const setFilter = (f: Filter) => router.replace(`/${lang}/admin/drivers${f === 'pending' ? '' : `?filter=${f}`}`, { scroll: false });
  const [counts, setCounts] = useState<Record<Filter, number> | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  // Bumped by live updates: new submissions and decisions by other staff appear without reloading.
  const [version, setVersion] = useState(0);
  useLiveRefresh(session.status === 'ready' ? [{ table: 'driver_profiles' }, { table: 'vehicles' }, { table: 'driver_documents' }] : null, () =>
    setVersion((v) => v + 1),
  );

  useEffect(() => {
    if (session.status !== 'ready') return;
    let active = true;
    (async () => {
      const supabase = createClient();
      // Counts for every tab: all approval statuses, and approved drivers with documents to check.
      const [all, pendingDocs] = await Promise.all([
        supabase.from('driver_profiles').select('user_id, approval_status').limit(10000),
        supabase.from('driver_documents').select('driver_id').eq('status', 'pending_review').limit(10000),
      ]);
      if (all.error) throw all.error;
      const approved = new Set((all.data ?? []).filter((d) => d.approval_status === 'approved').map((d) => d.user_id as string));
      // Staff without the documents permission read no documents (row security): that tab stays empty.
      const withDocs = [...new Set((pendingDocs.data ?? []).map((d) => d.driver_id as string))].filter((id) => approved.has(id));
      const tally = {} as Record<Filter, number>;
      for (const f of FILTERS) tally[f] = 0;
      for (const d of all.data ?? []) tally[d.approval_status as Status] += 1;
      tally.documents = withDocs.length;
      if (active) setCounts(tally);

      let query = supabase.from('driver_profiles').select('user_id, approval_status, submitted_at, reviewed_at');
      query = filter === 'documents' ? query.in('user_id', withDocs.length ? withDocs : ['00000000-0000-0000-0000-000000000000']) : query.eq('approval_status', filter);
      const { data: drivers, error } = await query.order('submitted_at', { ascending: true, nullsFirst: false }).limit(200);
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

  const formatDate = (iso: string | null) => (iso ? formatDay(iso, lang) : '—');
  const href = (r: Row) => `/${lang}/admin/drivers/${r.user_id}`;
  const columns: Column<Row>[] = [
    {
      key: 'name',
      header: t('admin.drivers.name'),
      mobile: 'title',
      sortValue: (r) => r.name,
      cell: (r) => (
        <Link href={href(r)} className="flex items-center gap-3 font-semibold text-ink hover:text-brand-600">
          <Avatar name={r.name} size={32} />
          {r.name}
        </Link>
      ),
    },
    { key: 'phone', header: t('admin.drivers.phone'), cell: (r) => <span className="num whitespace-nowrap text-ink-2">{r.phone ?? '—'}</span> },
    { key: 'vehicle', header: t('admin.drivers.vehicle'), sortValue: (r) => r.vehicle, cell: (r) => <span className="text-ink-2">{r.vehicle ?? '—'}</span> },
    { key: 'submitted', header: t('admin.drivers.submitted'), sortValue: (r) => r.submitted_at, cell: (r) => <span className="whitespace-nowrap text-ink-2">{formatDate(r.submitted_at)}</span> },
    { key: 'reviewed', header: t('admin.lists.reviewed'), sortValue: (r) => r.reviewed_at, cell: (r) => <span className="whitespace-nowrap text-muted">{formatDate(r.reviewed_at)}</span> },
    {
      key: 'status',
      header: t('admin.shipments.status'),
      mobile: 'badge',
      cell: (r) => <StatusChip status={r.approval_status}>{t(`admin.drivers.statuses.${r.approval_status}`)}</StatusChip>,
    },
  ];

  return (
    <AdminShell title={t('admin.drivers.title')} subtitle={t('admin.drivers.subtitle')}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      <DataTable
        key={filter}
        label={t('admin.drivers.title')}
        toolbar={
          <div className="mr-auto max-w-full">
            <FilterTabs
              label={t('admin.drivers.filter')}
              value={filter}
              onChange={(f) => {
                setRows(null);
                setFilter(f);
              }}
              options={FILTERS.map((f) => ({ key: f, label: t(f === 'documents' ? 'admin.drivers.documentsToCheck' : `admin.drivers.statuses.${f}`), count: counts?.[f] }))}
            />
          </div>
        }
        rows={rows}
        columns={columns}
        rowKey={(r) => r.user_id}
        rowHref={href}
        initialSort={{ key: 'submitted', dir: 'asc' }}
        empty={<EmptyState icon="truck" title={t('admin.drivers.empty')} />}
      />
    </AdminShell>
  );
}
