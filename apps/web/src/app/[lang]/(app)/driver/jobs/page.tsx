'use client';

import { loadDriverStanding } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { Countdown } from '@/components/app/Countdown';
import { DataTable, type Column, type Sort } from '@/components/app/DataTable';
import { EmptyState, Notice, StatusChip } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { Icon } from '@/components/icons';
import { useNowEverySecond } from '@/lib/clock';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { loadBoard, type BoardJob } from '@/lib/job-board';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

type QuickSort = 'soon' | 'newest' | 'heaviest';
const QUICK: Record<QuickSort, Sort> = {
  soon: { key: 'closes', dir: 'asc' },
  newest: { key: 'published', dir: 'desc' },
  heaviest: { key: 'weight', dir: 'desc' },
};

/**
 * Driver website: open jobs this driver qualifies for (the database decides), in a table with a live
 * countdown to the bid deadline (D-24). Search by city or goods, sort (the quick buttons or the column
 * headers), 25 rows a page. New jobs appear live; a job leaves the list the second its deadline passes.
 */
export default function DriverJobsPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [state, setState] = useState<{ jobs: BoardJob[]; bidJobIds: Set<string>; approved: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>(QUICK.soon);
  const now = useNowEverySecond();

  const load = useCallback(() => {
    if (!userId) return;
    Promise.all([loadBoard(), loadDriverStanding(userId)]).then(
      ([board, standing]) => {
        setState({ ...board, approved: standing.eligible });
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, [userId]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(userId ? [{ table: 'job_posts' }, { table: 'bids', filter: `driver_id=eq.${userId}` }, { table: 'driver_profiles', filter: `user_id=eq.${userId}` }] : null, load);

  // Searchable text per job: cities, regions and goods, in the page's language.
  const haystack = useMemo(() => {
    const map = new Map<string, string>();
    for (const j of state?.jobs ?? []) {
      map.set(
        j.id,
        [j.pickup_city, j.delivery_city, t(`region.${j.pickup_region}`), t(`region.${j.delivery_region}`), j.goods_summary, t(`cargo.${j.cargo_category}`)].join(' ').toLowerCase(),
      );
    }
    return map;
  }, [state, t]);

  const open = (state?.jobs ?? []).filter((j) => !now || new Date(j.bid_deadline).getTime() > now);
  const needle = query.trim().toLowerCase();
  const matching = needle ? open.filter((j) => haystack.get(j.id)?.includes(needle)) : open;
  const href = (job: BoardJob) => `/${lang}/driver/jobs/${job.id}`;

  const columns: Column<BoardJob>[] = [
    {
      key: 'route',
      header: t('web.cols.route'),
      mobile: 'title',
      sortValue: (j) => `${j.pickup_city} ${j.delivery_city}`,
      cell: (j) => (
        <Link href={href(j)} className="block">
          <span className="block font-semibold text-ink hover:text-brand-600">
            {j.pickup_city} <span className="text-brand-500">→</span> {j.delivery_city}
          </span>
          <span className="num block text-xs font-normal text-muted">{j.job_code}</span>
        </Link>
      ),
    },
    { key: 'goods', header: t('web.cols.goods'), className: 'max-w-[18rem]', cell: (j) => <span className="line-clamp-2 text-ink-2">{j.goods_summary}</span> },
    { key: 'weight', header: t('web.cols.weight'), align: 'right', sortValue: (j) => Number(j.weight_kg), cell: (j) => <span className="num whitespace-nowrap text-ink-2">{Number(j.weight_kg).toLocaleString()} kg</span> },
    {
      key: 'collection',
      header: t('web.cols.collection'),
      sortValue: (j) => j.collection_date,
      cell: (j) => (
        <span className="whitespace-nowrap text-ink-2">
          {formatDay(j.collection_date, lang)} · {t(`request.windows.${j.collection_window}`)}
        </span>
      ),
    },
    { key: 'published', header: t('web.cols.published'), mobile: 'hide', sortValue: (j) => j.published_at, cell: (j) => <span className="whitespace-nowrap text-muted">{formatDay(j.published_at, lang)}</span> },
    {
      key: 'closes',
      header: t('web.cols.closes'),
      mobile: 'badge',
      sortValue: (j) => j.bid_deadline,
      cell: (j) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <Countdown deadline={j.bid_deadline} now={now} />
          {state?.bidJobIds.has(j.id) && <StatusChip status="pending">{t('jobs.youBid')}</StatusChip>}
        </span>
      ),
    },
  ];

  return (
    <UserShell role="driver" active="/driver/jobs" path="/driver/jobs" title={t('nav.driver.jobs')} subtitle={state?.approved ? t('jobs.boardHint') : undefined}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {state && !state.approved ? (
        <EmptyState icon="shield" title={t('jobs.notApprovedTitle')} body={t('jobs.notApprovedBody')} />
      ) : (
        <DataTable
          label={t('nav.driver.jobs')}
          title={state ? t('web.jobs.count', { count: matching.length }) : undefined}
          toolbar={
            <>
              <label className="relative block w-full sm:w-72">
                <span className="sr-only">{t('web.jobs.search')}</span>
                <Icon name="search" size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('web.jobs.search')}
                  className="w-full rounded-xl border border-line bg-surface py-2 pl-10 pr-3 text-sm text-ink outline-none transition placeholder:text-muted focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
                />
              </label>
              <div role="group" aria-label={t('web.jobs.sortLabel')} className="flex gap-1 rounded-xl bg-wash p-1">
                {(Object.keys(QUICK) as QuickSort[]).map((s) => {
                  const on = sort.key === QUICK[s].key && sort.dir === QUICK[s].dir;
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSort(QUICK[s])}
                      className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${on ? 'bg-surface text-ink shadow-soft ring-1 ring-line' : 'text-muted hover:text-ink'}`}
                    >
                      {t(`web.jobs.sort.${s}`)}
                    </button>
                  );
                })}
              </div>
            </>
          }
          rows={state ? matching : null}
          columns={columns}
          rowKey={(j) => j.id}
          rowHref={href}
          sort={sort}
          onSortChange={setSort}
          pageSize={25}
          empty={open.length === 0 ? <EmptyState icon="search" title={t('jobs.emptyTitle')} body={t('jobs.emptyBody')} /> : <EmptyState icon="search" title={t('web.jobs.noMatch')} />}
        />
      )}
    </UserShell>
  );
}
