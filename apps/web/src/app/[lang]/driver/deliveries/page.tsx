'use client';

import { formatSantim } from '@freight/shared';
import { loadMyAssignments, type MyAssignment } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { EmptyState, Line, Loading, Notice, StatusChip } from '@/components/app/ui';
import { Icon } from '@/components/icons';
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
      {items && items.length === 0 && <EmptyState icon="truck" title={t('deliveries.empty')} />}
      {items && items.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((a, i) => {
            const advancePaid = !!a.money?.advance_paid_at;
            const step = a.bookingStatus;
            const moving = step && advancePaid && !['paid', 'advance_paid'].includes(step);
            return (
              <li key={a.id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
                <Link href={`/${lang}/driver/deliveries/${a.id}`} className="card card-hover grid gap-3 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="num text-sm font-semibold text-muted">{a.job?.job_code}</span>
                    <StatusChip status={moving ? step! : advancePaid ? 'advance_paid' : 'awaiting_payment'} live={step === 'in_transit'}>
                      {moving ? t(`assignment.chips.${step}`) : t(advancePaid ? 'deliveries.readySoon' : 'deliveries.waitingPayment')}
                    </StatusChip>
                  </div>
                  {a.job && (
                    <>
                      <div className="flex items-center gap-3">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                          <Icon name="truck" size={22} />
                        </span>
                        <p className="font-display text-lg font-semibold leading-tight text-ink">
                          {a.job.pickup_city} <span className="text-brand-500">→</span> {a.job.delivery_city}
                        </p>
                      </div>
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
