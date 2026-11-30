'use client';

import { formatSantim } from '@freight/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { DataTable, FilterTabs, type Column } from '@/components/app/DataTable';
import { EmptyState, Notice, StatCard } from '@/components/app/ui';
import { useAdminSession } from '@/lib/admin-session';
import { formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';

type Row = {
  id: string;
  shipment_id: string;
  driver_id: string;
  kind: string;
  amount_santim: number;
  method: string;
  external_reference: string | null;
  paid_at: string;
  shipment: { reference: string } | null;
  driver: string;
};

async function fetchPayouts(): Promise<Row[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('payouts')
    .select('id, shipment_id, driver_id, kind, amount_santim, method, external_reference, paid_at, shipment:shipments(reference)')
    .order('paid_at', { ascending: false })
    .limit(300);
  if (error) throw error;
  const ids = [...new Set((data ?? []).map((p) => p.driver_id as string))];
  const { data: people } = ids.length ? await supabase.from('profiles').select('id, full_name').in('id', ids) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string) || '—']));
  return ((data ?? []) as unknown as Omit<Row, 'driver'>[]).map((p) => ({ ...p, driver: names.get(p.driver_id) ?? '—' }));
}

type Kind = 'all' | 'advance' | 'balance';

/** Staff (record_payouts): ledger of advances and balances paid to drivers, newest first. Live. */
export default function AdminPayoutsPage() {
  const { lang, t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [kind, setKind] = useState<Kind>('all');
  useLiveRefresh(ready ? [{ table: 'payouts' }] : null, () => setVersion((v) => v + 1));

  useEffect(() => {
    if (!ready) return;
    let active = true;
    fetchPayouts().then(
      (next) => active && (setRows(next), setFailed(false)),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [ready, version]);

  const total = (k: Kind) => (rows ? rows.filter((r) => k === 'all' || r.kind === k).reduce((sum, r) => sum + r.amount_santim, 0) : null);
  const shown = rows ? rows.filter((r) => kind === 'all' || r.kind === kind) : null;

  const columns: Column<Row>[] = [
    {
      key: 'reference',
      header: t('admin.shipments.reference'),
      mobile: 'title',
      sortValue: (r) => r.shipment?.reference,
      cell: (r) => (
        <Link href={`/${lang}/admin/shipments/${r.shipment_id}`} className="num font-semibold text-ink hover:text-brand-600">
          {r.shipment?.reference}
        </Link>
      ),
    },
    { key: 'paid', header: t('admin.money.paidAt'), sortValue: (r) => r.paid_at, cell: (r) => <span className="whitespace-nowrap text-ink-2">{formatMoment(r.paid_at, lang)}</span> },
    { key: 'driver', header: t('admin.shipments.driver'), sortValue: (r) => r.driver, cell: (r) => <span className="text-ink-2">{r.driver}</span> },
    {
      key: 'kind',
      header: t('admin.money.kind'),
      mobile: 'badge',
      sortValue: (r) => r.kind,
      cell: (r) => (
        <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${r.kind === 'advance' ? 'bg-brand-50 text-brand-700' : 'bg-success-100 text-success-ink'}`}>
          {t(`admin.money.kinds.${r.kind}`)}
        </span>
      ),
    },
    {
      key: 'method',
      header: t('admin.money.method'),
      cell: (r) => (
        <span className="text-ink-2">
          {t(`admin.money.methods.${r.method}`)}
          {r.external_reference && <span className="block font-mono text-xs text-muted">{r.external_reference}</span>}
        </span>
      ),
    },
    { key: 'amount', header: t('admin.money.amount'), align: 'right', sortValue: (r) => r.amount_santim, cell: (r) => <span className="num whitespace-nowrap font-semibold text-ink">{formatSantim(r.amount_santim)}</span> },
  ];

  return (
    <AdminShell active="payouts" title={t('admin.money.payoutsTitle')} subtitle={t('admin.money.payoutsSubtitle')} path="/payouts">
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      <section aria-label={t('web.home.summary')} className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon="wallet" tone="success" label={t('admin.lists.paidTotal')} value={total('all')} format={(n) => formatSantim(n)} />
        <StatCard icon="card" label={t('admin.lists.advances')} value={total('advance')} format={(n) => formatSantim(n)} delay={60} />
        <StatCard icon="checkCircle" tone="aqua" label={t('admin.lists.balances')} value={total('balance')} format={(n) => formatSantim(n)} delay={120} />
        <StatCard icon="list" tone="ink" label={t('admin.lists.inList')} value={rows ? rows.length : null} delay={180} />
      </section>
      <DataTable
        label={t('admin.money.payoutsTitle')}
        toolbar={
          <div className="mr-auto">
            <FilterTabs
              label={t('admin.money.kind')}
              value={kind}
              onChange={setKind}
              options={(['all', 'advance', 'balance'] as Kind[]).map((k) => ({
                key: k,
                label: k === 'all' ? t('admin.shipments.all') : t(`admin.money.kinds.${k}`),
                count: rows ? rows.filter((r) => k === 'all' || r.kind === k).length : undefined,
              }))}
            />
          </div>
        }
        rows={shown}
        columns={columns}
        rowKey={(r) => r.id}
        initialSort={{ key: 'paid', dir: 'desc' }}
        empty={<EmptyState icon="wallet" title={t('admin.money.noPayouts')} />}
      />
    </AdminShell>
  );
}
