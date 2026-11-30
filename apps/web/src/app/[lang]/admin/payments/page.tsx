'use client';

import { formatSantim } from '@freight/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { DataTable, FilterTabs, type Column } from '@/components/app/DataTable';
import { EmptyState, Notice, StatCard, StatusChip } from '@/components/app/ui';
import { useAdminSession } from '@/lib/admin-session';
import { formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';

type Row = {
  id: string;
  shipment_id: string;
  amount_claimed_santim: number;
  transaction_ref: string;
  flags: string[];
  status: string;
  created_at: string;
  shipment: { reference: string } | null;
  quote: { total_santim: number } | null;
};

async function fetchPayments(showAll: boolean): Promise<Row[]> {
  let query = createClient()
    .from('payments')
    .select('id, shipment_id, amount_claimed_santim, transaction_ref, flags, status, created_at, shipment:shipments(reference), quote:quotes(total_santim)')
    .order('created_at', { ascending: !showAll })
    .limit(200);
  if (!showAll) query = query.eq('status', 'submitted');
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as Row[];
}

const differs = (r: Row) => !!r.quote && r.amount_claimed_santim !== r.quote.total_santim;

/** Staff (verify_payments): payments waiting for verification, oldest first. Live. */
export default function AdminPaymentsPage() {
  const { lang, t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const [showAll, setShowAll] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useLiveRefresh(ready ? [{ table: 'payments' }] : null, () => setVersion((v) => v + 1));

  useEffect(() => {
    if (!ready) return;
    let active = true;
    fetchPayments(showAll).then(
      (next) => active && (setRows(next), setFailed(false)),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [ready, showAll, version]);

  const href = (r: Row) => `/${lang}/admin/shipments/${r.shipment_id}`;
  // Summary of the rows on screen (the same query; nothing new is read).
  const sum = rows ? rows.reduce((a, r) => a + r.amount_claimed_santim, 0) : null;
  const flagged = rows ? rows.filter((r) => r.flags.length > 0).length : null;
  const mismatched = rows ? rows.filter(differs).length : null;

  const columns: Column<Row>[] = [
    {
      key: 'reference',
      header: t('admin.shipments.reference'),
      mobile: 'title',
      sortValue: (r) => r.shipment?.reference,
      cell: (r) => (
        <Link href={href(r)} className="num font-semibold text-ink hover:text-brand-600">
          {r.shipment?.reference}
        </Link>
      ),
    },
    {
      key: 'claimed',
      header: t('admin.money.claimed'),
      align: 'right',
      sortValue: (r) => r.amount_claimed_santim,
      cell: (r) => <span className={`num whitespace-nowrap font-semibold ${differs(r) ? 'text-danger' : 'text-ink'}`}>{formatSantim(r.amount_claimed_santim)}</span>,
    },
    { key: 'quoted', header: t('admin.money.quoted'), align: 'right', sortValue: (r) => r.quote?.total_santim, cell: (r) => <span className="num whitespace-nowrap text-ink-2">{r.quote ? formatSantim(r.quote.total_santim) : '—'}</span> },
    {
      key: 'ref',
      header: t('admin.money.txnRef'),
      cell: (r) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs text-ink-2">{r.transaction_ref}</span>
          {r.flags.map((f) => (
            <span key={f} className="whitespace-nowrap rounded-full bg-danger-100 px-2 py-0.5 text-xs font-semibold text-danger">
              {t(`admin.money.flags.${f}`)}
            </span>
          ))}
        </span>
      ),
    },
    { key: 'submitted', header: t('admin.money.submitted'), sortValue: (r) => r.created_at, cell: (r) => <span className="whitespace-nowrap text-muted">{formatMoment(r.created_at, lang)}</span> },
    {
      key: 'status',
      header: t('admin.shipments.status'),
      mobile: 'badge',
      sortValue: (r) => r.status,
      cell: (r) => <StatusChip status={r.status}>{t(`admin.money.paymentStatuses.${r.status}`)}</StatusChip>,
    },
  ];

  return (
    <AdminShell active="payments" title={t('admin.money.paymentsTitle')} subtitle={t('admin.money.paymentsSubtitle')} path="/payments">
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      <section aria-label={t('web.home.summary')} className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon="card" label={t('admin.lists.inList')} value={rows ? rows.length : null} />
        <StatCard icon="wallet" tone="aqua" label={t('admin.lists.claimedTotal')} value={sum} format={(n) => formatSantim(n)} delay={60} />
        <StatCard icon="shield" tone={flagged ? 'danger' : 'ink'} label={t('admin.lists.flagged')} value={flagged} delay={120} />
        <StatCard icon="activity" tone={mismatched ? 'sun' : 'ink'} label={t('admin.lists.mismatch')} value={mismatched} delay={180} />
      </section>
      <DataTable
        key={String(showAll)}
        label={t('admin.money.paymentsTitle')}
        toolbar={
          <div className="mr-auto">
            <FilterTabs
              label={t('admin.money.paymentsTitle')}
              value={showAll ? 'all' : 'verify'}
              onChange={(k) => {
                setRows(null);
                setShowAll(k === 'all');
              }}
              options={[
                { key: 'verify', label: t('admin.money.toVerify') },
                { key: 'all', label: t('admin.shipments.all') },
              ]}
            />
          </div>
        }
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        rowHref={href}
        initialSort={{ key: 'submitted', dir: showAll ? 'desc' : 'asc' }}
        empty={<EmptyState icon="card" title={t('admin.money.noPayments')} />}
      />
    </AdminShell>
  );
}
