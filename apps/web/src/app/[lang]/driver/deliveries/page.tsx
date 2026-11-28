'use client';

import { formatSantim } from '@freight/shared';
import { loadMyAssignments, type MyAssignment } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { Line, Loading, Notice, Pill } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

/** Driver website: jobs this driver was selected for, with their own amounts only. Live. */
export default function DriverDeliveriesPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [items, setItems] = useState<MyAssignment[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    loadMyAssignments().then(
      (rows) => {
        setItems(rows);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    if (userId) load();
  }, [userId, load]);
  useLiveRefresh(userId ? [{ table: 'assignments', filter: `driver_id=eq.${userId}` }, { table: 'payouts', filter: `driver_id=eq.${userId}` }] : null, load);

  return (
    <UserShell role="driver" active="/driver/deliveries" path="/driver/deliveries" title={t('nav.driver.deliveries')}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!items && !failed && <Loading />}
      {items && items.length === 0 && <p className="text-muted">{t('deliveries.empty')}</p>}
      {items && items.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((a) => {
            const advancePaid = !!a.money?.advance_paid_at;
            const step = a.bookingStatus;
            return (
              <li key={a.id}>
                <Link href={`/${lang}/driver/deliveries/${a.id}`} className="grid gap-2 rounded-3xl border border-line bg-foreground/[0.03] p-5 transition hover:border-coral">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold tabular-nums text-muted">{a.job?.job_code}</span>
                    <Pill strong={advancePaid}>{step && advancePaid && !['paid', 'advance_paid'].includes(step) ? t(`assignment.chips.${step}`) : t(advancePaid ? 'deliveries.readySoon' : 'deliveries.waitingPayment')}</Pill>
                  </div>
                  {a.job && (
                    <>
                      <p className="font-display text-xl font-bold">
                        {a.job.pickup_city} → {a.job.delivery_city}
                      </p>
                      <p className="text-sm text-muted">{t('jobs.collectionOn', { date: formatDay(a.job.collection_date, lang), window: t(`request.windows.${a.job.collection_window}`) })}</p>
                    </>
                  )}
                  {a.money && <Line label={t('deliveries.agreedPrice')} value={formatSantim(a.money.agreed_driver_price_santim)} strong />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </UserShell>
  );
}
