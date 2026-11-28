'use client';

import { bookingIdByReference, loadNotifications, markAllRead, type AppNotification } from '@freight/shared/api';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { Loading, Notice } from '@/components/app/ui';
import { UserShell, useSignedInRole } from '@/components/app/UserShell';
import { formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

/** In-app notifications for customers and drivers. Opening the list marks them as read. */
export default function NotificationsPage() {
  const { lang, t } = useT();
  const router = useRouter();
  const role = useSignedInRole();
  const session = useUserSession();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    loadNotifications().then(
      (list) => {
        setItems(list);
        setFailed(false);
        if (list.some((n) => !n.read_at)) void markAllRead();
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    if (role) load();
  }, [role, load]);
  useLiveRefresh(session.status === 'ready' ? [{ table: 'notifications', filter: `user_id=eq.${session.userId}` }] : null, load);

  async function open(n: AppNotification) {
    if (n.params.reference) {
      const id = await bookingIdByReference(n.params.reference);
      if (id) router.push(`/${lang}/customer/bookings/${id}`);
    } else if (n.type.startsWith('payout') || n.type.startsWith('delivery')) {
      router.push(`/${lang}/driver/deliveries`);
    } else if (n.params.job_code) {
      router.push(`/${lang}/driver/bids`);
    }
  }

  if (!role) return <main className="min-h-screen flex-1" aria-busy="true" />;
  return (
    <UserShell role={role} active="" path="/notifications" title={t('notifications.title')}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!items && !failed && <Loading />}
      {items && items.length === 0 && <p className="text-muted">{t('notifications.empty')}</p>}
      {items && items.length > 0 && (
        <ul className="grid divide-y divide-line overflow-hidden rounded-3xl border border-line bg-foreground/[0.03]">
          {items.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => open(n)} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-foreground/[0.04]">
                <span className={`h-2 w-2 shrink-0 rounded-full ${n.read_at ? 'bg-transparent' : 'bg-coral'}`} />
                <span className="grid flex-1 gap-0.5">
                  <span className={n.read_at ? '' : 'font-semibold'}>
                    {t(n.i18n_key, { ...n.params, statusLabel: n.params.status ? t(`booking.status.${n.params.status}`) : '' })}
                  </span>
                  <span className="text-sm text-muted">{formatMoment(n.created_at, lang)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </UserShell>
  );
}
