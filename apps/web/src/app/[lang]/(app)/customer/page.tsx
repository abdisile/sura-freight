'use client';

import { loadBookings, type BookingSummary } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { DataTable, FilterTabs, type Column } from '@/components/app/DataTable';
import { BannerArt, HeroSearchLink, HomeHeader } from '@/components/app/home';
import { buttonClass, EmptyState, Notice, StatCard, StatusChip } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { Icon } from '@/components/icons';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

const NEEDS_YOU = ['quoted', 'awaiting_payment'];
const DONE = ['delivered', 'settled'];
type Filter = 'all' | 'active' | 'needs' | 'done';
const MATCH: Record<Filter, (b: BookingSummary) => boolean> = {
  all: () => true,
  active: (b) => !DONE.includes(b.status),
  needs: (b) => NEEDS_YOU.includes(b.status),
  done: (b) => DONE.includes(b.status),
};

/**
 * Customer overview: a welcome banner with "Where are you sending goods?", four counts from the
 * customer's own bookings, the bookings waiting for them, and every booking in a sortable table with
 * filters. Status changes appear live. Row security returns only this customer's bookings.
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

  const count = (f: Filter) => (bookings ? bookings.filter(MATCH[f]).length : null);
  const needs = (bookings ?? []).filter(MATCH.needs);
  const shown = bookings ? bookings.filter(MATCH[filter]) : null;
  const href = (b: BookingSummary) => `/${lang}/customer/bookings/${b.id}`;

  const columns: Column<BookingSummary>[] = [
    {
      key: 'route',
      header: t('web.cols.route'),
      mobile: 'title',
      sortValue: (b) => `${b.pickup_city} ${b.delivery_city}`,
      cell: (b) => (
        <Link href={href(b)} className="font-semibold text-ink hover:text-brand-600">
          {b.pickup_city} <span className="text-brand-500">→</span> {b.delivery_city}
        </Link>
      ),
    },
    { key: 'reference', header: t('web.cols.reference'), sortValue: (b) => b.reference, cell: (b) => <span className="num text-ink-2">{b.reference}</span> },
    {
      key: 'collection',
      header: t('web.cols.collection'),
      sortValue: (b) => b.preferred_collection_date,
      cell: (b) => (
        <span className="whitespace-nowrap text-ink-2">
          {formatDay(b.preferred_collection_date, lang)} · {t(`request.windows.${b.preferred_window}`)}
        </span>
      ),
    },
    { key: 'requested', header: t('web.cols.requested'), sortValue: (b) => b.created_at, cell: (b) => <span className="whitespace-nowrap text-muted">{formatDay(b.created_at, lang)}</span> },
    {
      key: 'status',
      header: t('web.cols.status'),
      mobile: 'badge',
      sortValue: (b) => t(`booking.status.${b.status}`),
      cell: (b) => (
        <StatusChip status={b.status} live={b.status === 'in_transit'}>
          {t(`booking.status.${b.status}`)}
        </StatusChip>
      ),
    },
  ];

  return (
    <UserShell
      role="customer"
      active="/customer"
      path="/customer"
      hero={
        <HomeHeader aside={<BannerArt icon="route" />}>
          <h1 className="font-display text-lg font-semibold leading-snug text-white/90 sm:text-xl">{t('web.home.customerHeadline')}</h1>
          <HeroSearchLink href={`/${lang}/customer/new`} label={t('web.home.customerSearch')} icon="plus" />
        </HomeHeader>
      }
    >
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}

      <section aria-label={t('web.home.summary')} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard icon="truck" label={t('web.customerHome.statActive')} value={count('active')} />
        <StatCard icon="hourglass" tone="sun" label={t('web.customerHome.statNeeds')} value={count('needs')} delay={60} />
        <StatCard icon="checkCircle" tone="success" label={t('web.customerHome.statDone')} value={count('done')} delay={120} />
        <StatCard icon="package" tone="aqua" label={t('web.customerHome.statTotal')} value={count('all')} delay={180} />
      </section>

      {needs.length > 0 && (
        <section className="animate-rise mt-6 rounded-2xl border border-sun/40 bg-sun-100 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sun text-[#451a03]">
              <Icon name="bell" size={19} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-ink">{t('web.customerHome.needsTitle')}</h2>
              <p className="text-sm text-ink-2">{t('web.customerHome.needsBody')}</p>
            </div>
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {needs.slice(0, 4).map((b) => (
              <li key={b.id}>
                <Link href={href(b)} className="flex items-center gap-3 rounded-xl bg-surface px-4 py-3 shadow-soft transition hover:-translate-y-0.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">
                      {b.pickup_city} → {b.delivery_city}
                    </span>
                    <span className="num block text-xs text-muted">{b.reference}</span>
                  </span>
                  <StatusChip status={b.status}>{t(`booking.status.${b.status}`)}</StatusChip>
                  <Icon name="chevronRight" size={16} className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div id="bookings" className="mt-6 scroll-mt-24">
        <DataTable
          label={t('web.customerHome.listTitle')}
          title={t('web.customerHome.listTitle')}
          toolbar={
            <FilterTabs
              label={t('web.customerHome.listTitle')}
              value={filter}
              onChange={setFilter}
              options={(['all', 'active', 'needs', 'done'] as Filter[]).map((f) => ({ key: f, label: t(`web.customerHome.filter.${f}`), count: count(f) ?? undefined }))}
            />
          }
          rows={shown}
          columns={columns}
          rowKey={(b) => b.id}
          rowHref={href}
          initialSort={{ key: 'requested', dir: 'desc' }}
          empty={
            bookings && bookings.length === 0 ? (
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
            ) : (
              <EmptyState icon="list" title={t('web.nothingHere')} />
            )
          }
        />
      </div>
    </UserShell>
  );
}
