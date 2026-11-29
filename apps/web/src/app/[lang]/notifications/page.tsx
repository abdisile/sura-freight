'use client';

import { bookingIdByReference, loadNotifications, markAllRead, type AppNotification } from '@freight/shared/api';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { EmptyState, Loading, Notice } from '@/components/app/ui';
import { Icon, type IconName } from '@/components/icons';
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

  const iconFor = (n: AppNotification): IconName =>
    n.type.startsWith('payout') ? 'wallet' : n.type.startsWith('delivery') ? 'checkCircle' : n.params.job_code ? 'route' : n.type.startsWith('payment') ? 'card' : 'package';

  if (!role) return <main className="min-h-screen flex-1 bg-wash" aria-busy="true" />;
  return (
    <UserShell active="/notifications" path="/notifications" title={t('notifications.title')}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!items && !failed && <Loading />}
      {items && items.length === 0 && <EmptyState icon="bell" title={t('notifications.empty')} />}
      {items && items.length > 0 && (
        <ul className="card grid divide-y divide-line overflow-hidden">
          {items.map((n, i) => (
            <li key={n.id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}>
              <button type="button" onClick={() => open(n)} className="flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-brand-50/60">
                <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${n.read_at ? 'border border-line bg-surface text-muted' : 'bg-brand-50 text-brand-600'}`}>
                  <Icon name={iconFor(n)} size={20} />
                  {!n.read_at && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-sun ring-2 ring-surface" />}
                </span>
                <span className="grid flex-1 gap-0.5">
                  <span className={n.read_at ? 'text-ink-2' : 'font-semibold text-ink'}>
                    {t(n.i18n_key, { ...n.params, statusLabel: n.params.status ? t(`booking.status.${n.params.status}`) : '' })}
                  </span>
                  <span className="text-sm text-muted">{formatMoment(n.created_at, lang)}</span>
                </span>
                <Icon name="chevronRight" size={18} className="shrink-0 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </UserShell>
  );
}
