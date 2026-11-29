'use client';

import { loadBookings, type BookingSummary } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { HeroSearchLink, HomeHeader, ListRow, QuickActions, SummaryCard } from '@/components/app/home';
import { buttonClass, EmptyState, Loading, Notice, SectionTitle, StatusChip } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { Icon } from '@/components/icons';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

const NEEDS_YOU = ['quoted', 'awaiting_payment'];
const DONE = ['delivered', 'settled'];
type Filter = 'all' | 'active' | 'needs' | 'done';

/**
 * Customer home, like the app: greeting header with a "Where are you sending goods?" button, one
 * summary card, quick actions and the bookings as compact rows. Status changes appear live.
 */
export default function CustomerHomePage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'customer' ? session.userId : null;
  const [bookings, setBookings] = useState<BookingSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');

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

  const count = (test: (b: BookingSummary) => boolean) => (bookings ? bookings.filter(test).length : null);
  const shown = (bookings ?? []).filter((b) =>
    filter === 'all' ? true : filter === 'needs' ? NEEDS_YOU.includes(b.status) : filter === 'done' ? DONE.includes(b.status) : !DONE.includes(b.status),
  );

  return (
    <UserShell
      role="customer"
      active="/customer"
      path="/customer"
      bellInHero
      hero={
        <HomeHeader>
          <h1 className="font-display text-xl font-bold leading-snug text-white sm:text-2xl">{t('web.home.customerHeadline')}</h1>
          <HeroSearchLink href={`/${lang}/customer/new`} label={t('web.home.customerSearch')} icon="plus" />
        </HomeHeader>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
        <SummaryCard
          label={t('web.home.summary')}
          stats={[
            { label: t('web.customerHome.statActive'), value: count((b) => !DONE.includes(b.status)) },
            { label: t('web.customerHome.statNeeds'), value: count((b) => NEEDS_YOU.includes(b.status)) },
            { label: t('web.customerHome.statDone'), value: count((b) => DONE.includes(b.status)) },
          ]}
        />
        <QuickActions
          label={t('web.home.quickActions')}
          items={[
            { href: `/${lang}/customer/new`, label: t('nav.customer.newRequest'), icon: 'plus', tint: 'blue' },
            { href: `/${lang}/customer#bookings`, label: t('web.customerHome.listTitle'), icon: 'list', tint: 'amber' },
            { href: `/${lang}/support`, label: t('nav.customer.support'), icon: 'help', tint: 'green' },
            { href: `/${lang}/account`, label: t('nav.customer.account'), icon: 'user', tint: 'aqua' },
          ]}
        />
      </div>

      <div id="bookings" className="mt-8 scroll-mt-24">
        <SectionTitle>{t('web.customerHome.listTitle')}</SectionTitle>
        <div role="tablist" aria-label={t('web.customerHome.listTitle')} className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {(['all', 'active', 'needs', 'done'] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${
                filter === f ? 'bg-primary text-white shadow-[0_8px_18px_-8px_rgb(var(--glow)/0.8)]' : 'border border-line bg-surface text-ink-2 hover:border-brand-500 hover:text-brand-600'
              }`}
            >
              {t(`web.customerHome.filter.${f}`)}
            </button>
          ))}
        </div>

        {failed && <Notice tone="error">{t('errors.network')}</Notice>}
        {!bookings && !failed && <Loading />}
        {bookings && bookings.length === 0 && (
          <EmptyState
            icon="package"
            title={t('bookings.emptyTitle')}
            body={t('bookings.emptyBody')}
            action={
              <Link href={`/${lang}/customer/new`} className={buttonClass()}>
                <Icon name="plus" size={16} strokeWidth={2.5} />
                {t('nav.customer.newRequest')}
              </Link>
            }
          />
        )}
        {bookings && bookings.length > 0 && shown.length === 0 && <EmptyState icon="list" title={t('web.nothingHere')} />}
        {shown.length > 0 && (
          <ul key={filter} className="card animate-rise divide-y divide-line overflow-hidden">
            {shown.map((b) => (
              <li key={b.id}>
                <ListRow
                  href={`/${lang}/customer/bookings/${b.id}`}
                  icon="route"
                  status={b.status}
                  title={
                    <>
                      {b.pickup_city} <span className="text-brand-500">→</span> {b.delivery_city}
                    </>
                  }
                  detail={`${b.reference} · ${formatDay(b.preferred_collection_date, lang)}`}
                  chip={
                    <StatusChip status={b.status} live={b.status === 'in_transit'}>
                      {t(`booking.status.${b.status}`)}
                    </StatusChip>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </UserShell>
  );
}
