'use client';

import { timeLeft } from '@freight/shared';
import { loadDriverStanding, loadJobBoard, type Job } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { Loading, Notice, Pill } from '@/components/app/ui';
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
    <UserShell role="driver" active="/driver/jobs" path="/driver/jobs" title={t('nav.driver.jobs')}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!state && !failed && <Loading />}
      {state && !state.approved && <Notice tone="info">{`${t('jobs.notApprovedTitle')}. ${t('jobs.notApprovedBody')}`}</Notice>}
      {state && state.approved && jobs.length === 0 && <Notice tone="info">{`${t('jobs.emptyTitle')}. ${t('jobs.emptyBody')}`}</Notice>}
      {state && state.approved && jobs.length > 0 && (
        <>
          <p className="mb-4 text-muted">{t('jobs.boardHint')}</p>
          <ul className="grid gap-3 md:grid-cols-2">
            {jobs.map((job) => (
              <li key={job.id}>
                <Link href={`/${lang}/driver/jobs/${job.id}`} className="grid gap-2 rounded-3xl border border-line bg-foreground/[0.03] p-5 transition hover:border-coral">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold tabular-nums text-muted">{job.job_code}</span>
                    {state.bidJobIds.has(job.id) ? <Pill strong>{t('jobs.youBid')}</Pill> : <span className="text-sm font-semibold text-coral">{deadline(job.bid_deadline)}</span>}
                  </div>
                  <p className="font-display text-xl font-bold">
                    {job.pickup_city} → {job.delivery_city}
                  </p>
                  <p className="text-sm">{job.goods_summary}</p>
                  <p className="text-sm text-muted">
                    {Number(job.weight_kg).toLocaleString()} kg · {formatDay(job.collection_date, lang)} · {t(`request.windows.${job.collection_window}`)}
                    {job.approx_distance_km ? ` · ~${job.approx_distance_km} km` : ''}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </UserShell>
  );
}
