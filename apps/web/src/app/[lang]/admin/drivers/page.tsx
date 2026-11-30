'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { DataTable, FilterTabs, type Column } from '@/components/app/DataTable';
import { Avatar, EmptyState, Notice, StatusChip } from '@/components/app/ui';
import { useAdminSession } from '@/lib/admin-session';
import { formatDay } from '@/lib/format';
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
    <AdminShell active="drivers" title={t('admin.drivers.title')} subtitle={t('admin.drivers.subtitle')} path="/drivers">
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
              options={FILTERS.map((f) => ({ key: f, label: t(`admin.drivers.statuses.${f}`) }))}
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
