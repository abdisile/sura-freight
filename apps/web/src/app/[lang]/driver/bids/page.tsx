'use client';

import { formatSantim } from '@freight/shared';
import { loadMyBids, type BidWithJob } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { DataTable, FilterTabs, type Column } from '@/components/app/DataTable';
import { EmptyState, Notice, StatCard, StatusChip } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

type Filter = 'all' | 'submitted' | 'selected' | 'not_selected';

/** Driver website: every bid with its outcome, counted and in a sortable table. "Selected" / "Not selected" appear live. */
export default function DriverBidsPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [bids, setBids] = useState<BidWithJob[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(() => {
    loadMyBids().then(
      (rows) => {
        setBids(rows);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    if (userId) load();
  }, [userId, load]);
  useLiveRefresh(userId ? [{ table: 'bids', filter: `driver_id=eq.${userId}` }] : null, load);

  const count = (f: Filter) => (bids ? bids.filter((b) => f === 'all' || b.status === f).length : null);
  const shown = bids ? bids.filter((b) => filter === 'all' || b.status === filter) : null;
  const href = (b: BidWithJob) => `/${lang}/driver/jobs/${b.job_post_id}`;

  const columns: Column<BidWithJob>[] = [
    {
      key: 'route',
      header: t('web.cols.route'),
      mobile: 'title',
      sortValue: (b) => (b.job ? `${b.job.pickup_city} ${b.job.delivery_city}` : null),
      cell: (b) =>
        b.job ? (
          <Link href={href(b)} className="font-semibold text-ink hover:text-brand-600">
            {b.job.pickup_city} <span className="text-brand-500">→</span> {b.job.delivery_city}
          </Link>
        ) : (
          '—'
        ),
    },
    { key: 'job', header: t('web.cols.job'), sortValue: (b) => b.job?.job_code, cell: (b) => <span className="num text-ink-2">{b.job?.job_code ?? '—'}</span> },
    {
      key: 'collection',
      header: t('web.cols.collection'),
      sortValue: (b) => b.job?.collection_date,
      cell: (b) =>
        b.job ? (
          <span className="whitespace-nowrap text-ink-2">{formatDay(b.job.collection_date, lang)}</span>
        ) : (
          '—'
        ),
    },
    { key: 'sent', header: t('web.cols.sent'), sortValue: (b) => b.created_at, cell: (b) => <span className="whitespace-nowrap text-muted">{formatDay(b.created_at, lang)}</span> },
    { key: 'price', header: t('web.cols.price'), align: 'right', sortValue: (b) => b.price_santim, cell: (b) => <span className="num whitespace-nowrap font-semibold text-ink">{formatSantim(b.price_santim)}</span> },
    { key: 'status', header: t('web.cols.status'), mobile: 'badge', sortValue: (b) => b.status, cell: (b) => <StatusChip status={b.status}>{t(`jobs.bidStatus.${b.status}`)}</StatusChip> },
  ];

  return (
    <UserShell role="driver" active="/driver/bids" path="/driver/bids" title={t('nav.driver.bids')}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      <section aria-label={t('web.home.summary')} className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard icon="hourglass" tone="sun" label={t('jobs.bidStatus.submitted')} value={count('submitted')} />
        <StatCard icon="checkCircle" tone="success" label={t('jobs.bidStatus.selected')} value={count('selected')} delay={60} />
        <StatCard icon="list" tone="ink" label={t('jobs.bidStatus.not_selected')} value={count('not_selected')} delay={120} className="col-span-2 sm:col-span-1" />
      </section>
      <DataTable
        label={t('nav.driver.bids')}
        toolbar={
          <FilterTabs
            label={t('nav.driver.bids')}
            value={filter}
            onChange={setFilter}
            options={(['all', 'submitted', 'selected', 'not_selected'] as Filter[]).map((f) => ({
              key: f,
              label: f === 'all' ? t('web.customerHome.filter.all') : t(`jobs.bidStatus.${f}`),
              count: count(f) ?? undefined,
            }))}
          />
        }
        rows={shown}
        columns={columns}
        rowKey={(b) => b.id}
        rowHref={href}
        initialSort={{ key: 'sent', dir: 'desc' }}
        empty={<EmptyState icon="list" title={t('jobs.noBids')} />}
      />
    </UserShell>
  );
}
