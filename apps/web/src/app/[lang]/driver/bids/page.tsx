'use client';

import { formatSantim } from '@freight/shared';
import { loadMyBids, type BidWithJob } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { EmptyState, Loading, Notice, StatusChip } from '@/components/app/ui';
import { Icon } from '@/components/icons';
import { UserShell } from '@/components/app/UserShell';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

/** Driver website: every bid with its outcome. "Selected" / "Not selected" appear live. */
export default function DriverBidsPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [bids, setBids] = useState<BidWithJob[] | null>(null);
  const [failed, setFailed] = useState(false);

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

  return (
    <UserShell role="driver" active="/driver/bids" path="/driver/bids" title={t('nav.driver.bids')}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!bids && !failed && <Loading />}
      {bids && bids.length === 0 && <EmptyState icon="list" title={t('jobs.noBids')} />}
      {bids && bids.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {bids.map((b, i) => (
            <li key={b.id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
              <Link href={`/${lang}/driver/jobs/${b.job_post_id}`} className="card card-hover grid gap-3 p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="num text-sm font-semibold text-muted">{b.job?.job_code}</span>
                  <StatusChip status={b.status}>{t(`jobs.bidStatus.${b.status}`)}</StatusChip>
                </div>
                {b.job && (
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                      <Icon name="route" size={22} />
                    </span>
                    <p className="font-display text-lg font-semibold leading-tight text-ink">
                      {b.job.pickup_city} <span className="text-brand-500">→</span> {b.job.delivery_city}
                    </p>
                  </div>
                )}
                <div className="flex items-end justify-between gap-3">
                  {b.job && <p className="text-sm text-muted">{t('jobs.collectionOn', { date: formatDay(b.job.collection_date, lang), window: t(`request.windows.${b.job.collection_window}`) })}</p>}
                  <p className="num shrink-0 text-xl font-bold text-brand-700">{formatSantim(b.price_santim)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </UserShell>
  );
}
