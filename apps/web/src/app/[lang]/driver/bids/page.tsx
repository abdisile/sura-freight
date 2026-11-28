'use client';

import { formatSantim } from '@freight/shared';
import { loadMyBids, type BidWithJob } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { Loading, Notice, Pill } from '@/components/app/ui';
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
      {bids && bids.length === 0 && <p className="text-muted">{t('jobs.noBids')}</p>}
      {bids && bids.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {bids.map((b) => (
            <li key={b.id}>
              <Link href={`/${lang}/driver/jobs/${b.job_post_id}`} className="grid gap-2 rounded-3xl border border-line bg-foreground/[0.03] p-5 transition hover:border-coral">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold tabular-nums text-muted">{b.job?.job_code}</span>
                  <Pill strong={b.status === 'selected'}>{t(`jobs.bidStatus.${b.status}`)}</Pill>
                </div>
                {b.job && (
                  <p className="font-display text-xl font-bold">
                    {b.job.pickup_city} → {b.job.delivery_city}
                  </p>
                )}
                <p className="text-lg font-bold">{formatSantim(b.price_santim)}</p>
                {b.job && <p className="text-sm text-muted">{t('jobs.collectionOn', { date: formatDay(b.job.collection_date, lang), window: t(`request.windows.${b.job.collection_window}`) })}</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </UserShell>
  );
}
