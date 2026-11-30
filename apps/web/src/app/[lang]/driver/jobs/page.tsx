'use client';

import { loadDriverStanding } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { Countdown } from '@/components/app/Countdown';
import { EmptyState, Loading, Notice, StatusChip } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { Icon } from '@/components/icons';
import { useNowEverySecond } from '@/lib/clock';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { loadBoard, type BoardJob } from '@/lib/job-board';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

type Sort = 'soon' | 'newest' | 'heaviest';
const PAGE = 20;

const SORTS: Record<Sort, (a: BoardJob, b: BoardJob) => number> = {
  soon: (a, b) => a.bid_deadline.localeCompare(b.bid_deadline),
  newest: (a, b) => b.published_at.localeCompare(a.published_at),
  heaviest: (a, b) => Number(b.weight_kg) - Number(a.weight_kg),
};

/**
 * Driver website: open jobs this driver qualifies for (the database decides), as compact rows with a
 * live countdown to the bid deadline (D-24). Search by city or goods, sort, and load 20 at a time.
 * New jobs appear live; a job leaves the list the second its deadline passes.
 */
export default function DriverJobsPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [state, setState] = useState<{ jobs: BoardJob[]; bidJobIds: Set<string>; approved: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('soon');
  const [shown, setShown] = useState(PAGE);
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
  const matching = (needle ? open.filter((j) => haystack.get(j.id)?.includes(needle)) : open).sort(SORTS[sort]);
  const visible = matching.slice(0, shown);

  return (
    <UserShell role="driver" active="/driver/jobs" path="/driver/jobs" title={t('nav.driver.jobs')} subtitle={state?.approved ? t('jobs.boardHint') : undefined}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!state && !failed && <Loading />}
      {state && !state.approved && <EmptyState icon="shield" title={t('jobs.notApprovedTitle')} body={t('jobs.notApprovedBody')} />}
      {state && state.approved && (
        <div className="grid gap-4">
          <section className="card grid gap-3 p-4 sm:p-5">
            <label className="relative block">
              <span className="sr-only">{t('web.jobs.search')}</span>
              <Icon name="search" size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShown(PAGE);
                }}
                placeholder={t('web.jobs.search')}
                className="w-full rounded-2xl border border-line bg-surface py-3 pl-11 pr-4 text-[15px] text-ink outline-none transition placeholder:text-muted focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="group" aria-label={t('web.jobs.sortLabel')} className="flex flex-wrap gap-2">
                {(['soon', 'newest', 'heaviest'] as Sort[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={sort === s}
                    onClick={() => setSort(s)}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                      sort === s ? 'bg-primary text-white' : 'border border-line bg-surface text-ink-2 hover:border-brand-500 hover:text-brand-600'
                    }`}
                  >
                    {t(`web.jobs.sort.${s}`)}
                  </button>
                ))}
              </div>
              <p className="text-sm text-muted" aria-live="polite">
                {t('web.jobs.count', { count: matching.length })}
              </p>
            </div>
          </section>

          {open.length === 0 && <EmptyState icon="search" title={t('jobs.emptyTitle')} body={t('jobs.emptyBody')} />}
          {open.length > 0 && matching.length === 0 && <EmptyState icon="search" title={t('web.jobs.noMatch')} />}
          {visible.length > 0 && (
            <ul className="card divide-y divide-line overflow-hidden">
              {visible.map((job) => (
                <li key={job.id}>
                  <Link href={`/${lang}/driver/jobs/${job.id}`} className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-brand-50/60 sm:gap-4 sm:px-5">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                      <Icon name="route" size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
                        {job.pickup_city} <span className="text-brand-500">→</span> {job.delivery_city}
                      </span>
                      <span className="block truncate text-sm text-muted">
                        {job.goods_summary} · {Number(job.weight_kg).toLocaleString()} kg · {formatDay(job.collection_date, lang)}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1.5">
                      <Countdown deadline={job.bid_deadline} now={now} />
                      {state.bidJobIds.has(job.id) && <StatusChip status="pending">{t('jobs.youBid')}</StatusChip>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {matching.length > shown && (
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE)}
              className="mx-auto rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-ink transition hover:border-brand-500 hover:text-brand-600"
            >
              {t('web.jobs.loadMore', { shown: visible.length, total: matching.length })}
            </button>
          )}
        </div>
      )}
    </UserShell>
  );
}
