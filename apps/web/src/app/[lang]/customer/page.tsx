'use client';

import { loadBookings, type BookingSummary } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { buttonClass, Loading, Notice, Pill } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

const NEEDS_YOU = ['quoted', 'awaiting_payment'];

/** Customer website: their bookings, newest first. Status changes appear live. */
export default function CustomerBookingsPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'customer' ? session.userId : null;
  const [bookings, setBookings] = useState<BookingSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    loadBookings().then(
      (rows) => {
        setBookings(rows);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    if (userId) load();
  }, [userId, load]);
  useLiveRefresh(userId ? [{ table: 'shipments', filter: `customer_id=eq.${userId}` }] : null, load);

  return (
    <UserShell role="customer" active="/customer" path="/customer" title={t('nav.customer.bookings')}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!bookings && !failed && <Loading />}
      {bookings && bookings.length === 0 && (
        <div className="grid justify-items-center gap-3 rounded-3xl border border-line bg-foreground/[0.03] p-10 text-center">
          <p className="font-display text-xl font-bold">{t('bookings.emptyTitle')}</p>
          <p className="text-muted">{t('bookings.emptyBody')}</p>
          <Link href={`/${lang}/customer/new`} className={buttonClass()}>
            {t('nav.customer.newRequest')}
          </Link>
        </div>
      )}
      {bookings && bookings.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {bookings.map((b) => (
            <li key={b.id}>
              <Link href={`/${lang}/customer/bookings/${b.id}`} className="grid gap-2 rounded-3xl border border-line bg-foreground/[0.03] p-5 transition hover:border-coral">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold tabular-nums">{b.reference}</span>
                  <Pill strong={NEEDS_YOU.includes(b.status) || b.status === 'delivered' || b.status === 'settled'}>{t(`booking.status.${b.status}`)}</Pill>
                </div>
                <p className="font-display text-xl font-bold">
                  {b.pickup_city} → {b.delivery_city}
                </p>
                <p className="text-sm text-muted">
                  {t('bookings.collection', { date: formatDay(b.preferred_collection_date, lang), window: t(`request.windows.${b.preferred_window}`) })}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </UserShell>
  );
}
