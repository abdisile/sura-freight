'use client';

import { timeLeft } from '@freight/shared';
import { loadDriverStanding, loadJobBoard, type Job } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { EmptyState, Loading, Notice, StatusChip } from '@/components/app/ui';
import { Icon } from '@/components/icons';
import { UserShell } from '@/components/app/UserShell';
import { formatDay } from '@/lib/format';
import { useNow } from '@/lib/clock';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

/** Driver website: open jobs this driver qualifies for (the database decides). New jobs appear live. */
export default function DriverJobsPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [state, setState] = useState<{ jobs: Job[]; bidJobIds: Set<string>; approved: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const now = useNow();
  const load = useCallback(() => {
    if (!userId) return;
    Promise.all([loadJobBoard(), loadDriverStanding(userId)]).then(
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

  const jobs = state?.jobs.filter((j) => new Date(j.bid_deadline).getTime() > now) ?? [];
  const deadline = (iso: string) => {
    const left = timeLeft(iso, now);
    if (!left) return t('jobs.closed');
    return left.days > 0 ? t('jobs.closesInDays', { d: left.days, h: left.hours }) : t('jobs.closesInHours', { h: left.hours, m: left.minutes });
  };

  return (
    <UserShell role="driver" active="/driver/jobs" path="/driver/jobs" title={t('nav.driver.jobs')} subtitle={state?.approved && jobs.length > 0 ? t('jobs.boardHint') : undefined}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!state && !failed && <Loading />}
      {state && !state.approved && <EmptyState icon="shield" title={t('jobs.notApprovedTitle')} body={t('jobs.notApprovedBody')} />}
      {state && state.approved && jobs.length === 0 && <EmptyState icon="search" title={t('jobs.emptyTitle')} body={t('jobs.emptyBody')} />}
      {state && state.approved && jobs.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {jobs.map((job, i) => (
            <li key={job.id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
              <Link href={`/${lang}/driver/jobs/${job.id}`} className="card card-hover grid gap-3 p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="num text-sm font-semibold text-muted">{job.job_code}</span>
                  {state.bidJobIds.has(job.id) ? (
                    <StatusChip status="pending">{t('jobs.youBid')}</StatusChip>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-sun-100 px-2.5 py-1 text-xs font-semibold text-sun-ink">
                      <Icon name="clock" size={13} />
                      {deadline(job.bid_deadline)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                    <Icon name="route" size={22} />
                  </span>
                  <p className="font-display text-lg font-semibold leading-tight text-ink">
                    {job.pickup_city} <span className="text-brand-500">→</span> {job.delivery_city}
                  </p>
                </div>
                <p className="text-sm text-ink-2">{job.goods_summary}</p>
                <div className="flex flex-wrap gap-2 text-xs font-semibold text-ink-2">
                  <span className="rounded-full bg-brand-50 px-2.5 py-1 text-brand-700">{Number(job.weight_kg).toLocaleString()} kg</span>
                  <span className="rounded-full bg-brand-50 px-2.5 py-1 text-brand-700">
                    {formatDay(job.collection_date, lang)} · {t(`request.windows.${job.collection_window}`)}
                  </span>
                  {job.approx_distance_km ? <span className="rounded-full bg-brand-50 px-2.5 py-1 text-brand-700">~{job.approx_distance_km} km</span> : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </UserShell>
  );
}
