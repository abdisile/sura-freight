'use client';

import { BOOKING_STATUSES } from '@freight/shared';
import { loadBookings, type BookingSummary } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { buttonClass, EmptyState, IconTile, Loading, Notice, SectionTitle, StatCard, StatusChip } from '@/components/app/ui';
import { PageHero, UserShell } from '@/components/app/UserShell';
import { Icon } from '@/components/icons';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

const NEEDS_YOU = ['quoted', 'awaiting_payment'];
const DONE = ['delivered', 'settled'];
type Filter = 'all' | 'active' | 'needs' | 'done';

const progress = (status: string) => Math.round(((BOOKING_STATUSES.indexOf(status as (typeof BOOKING_STATUSES)[number]) + 1) / BOOKING_STATUSES.length) * 100);

/** Customer website home: greeting, quick actions, numbers and their bookings. Status changes appear live. */
export default function CustomerBookingsPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'customer' ? session.userId : null;
  const name = session.status === 'ready' ? session.name.split(' ')[0] : '';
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
  const needs = (bookings ?? []).filter((b) => NEEDS_YOU.includes(b.status));
  const shown = (bookings ?? []).filter((b) =>
    filter === 'all' ? true : filter === 'needs' ? NEEDS_YOU.includes(b.status) : filter === 'done' ? DONE.includes(b.status) : !DONE.includes(b.status),
  );

  return (
    <UserShell
      role="customer"
      active="/customer"
      path="/customer"
      hero={
        <PageHero
          eyebrow={name ? t('web.hello', { name }) : t('web.helloAnon')}
          title={t('web.customerHome.title')}
          body={t('web.customerHome.body')}
          aside={<HeroTruck />}
        >
          <Link href={`/${lang}/customer/new`} className="btn btn-sun">
            <Icon name="plus" size={18} strokeWidth={2.5} />
            {t('nav.customer.newRequest')}
          </Link>
          <a href="#bookings" className="btn btn-glass">
            {t('web.customerHome.listTitle')}
          </a>
        </PageHero>
      }
    >
      <div className="mt-6 grid grid-cols-4 gap-3 sm:gap-4">
        <IconTile icon="plus" label={t('nav.customer.newRequest')} href={`/${lang}/customer/new`} />
        <IconTile icon="list" label={t('web.customerHome.listTitle')} href={`/${lang}/customer#bookings`} delay={60} />
        <IconTile icon="help" label={t('nav.customer.support')} href={`/${lang}/support`} delay={120} />
        <IconTile icon="user" label={t('nav.customer.account')} href={`/${lang}/account`} delay={180} />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard icon="truck" label={t('web.customerHome.statActive')} value={count((b) => !DONE.includes(b.status))} />
        <StatCard icon="hourglass" tone="sun" label={t('web.customerHome.statNeeds')} value={count((b) => NEEDS_YOU.includes(b.status))} delay={60} />
        <StatCard icon="checkCircle" label={t('web.customerHome.statDone')} value={count((b) => DONE.includes(b.status))} delay={120} />
        <StatCard icon="package" tone="aqua" label={t('web.customerHome.statTotal')} value={bookings ? bookings.length : null} delay={180} />
      </div>

      {needs.length > 0 && (
        <section className="animate-rise mt-6 overflow-hidden rounded-2xl border border-sun/50 bg-sun-100">
          <div className="flex items-center gap-3 px-5 pt-5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-sun text-[#451a03]">
              <Icon name="sparkle" size={20} />
            </span>
            <div>
              <h2 className="font-display font-semibold text-ink">{t('web.customerHome.needsTitle')}</h2>
              <p className="text-sm text-ink-2">{t('web.customerHome.needsBody')}</p>
            </div>
          </div>
          <ul className="mt-4 grid gap-px bg-sun/30">
            {needs.map((b) => (
              <li key={b.id} className="bg-sun-100">
                <Link href={`/${lang}/customer/bookings/${b.id}`} className="flex items-center justify-between gap-3 px-5 py-3 transition hover:bg-sun/20">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">
                      {b.pickup_city} → {b.delivery_city}
                    </span>
                    <span className="num text-xs text-ink-2">{b.reference}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <StatusChip status={b.status}>{t(`booking.status.${b.status}`)}</StatusChip>
                    <Icon name="chevronRight" size={18} className="text-ink-2" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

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
                filter === f ? 'bg-brand-600 text-white shadow-[0_8px_18px_-8px_rgb(var(--glow)/0.8)]' : 'border border-line bg-surface text-ink-2 hover:border-brand-500 hover:text-brand-600'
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
          <ul key={filter} className="animate-rise grid gap-3 md:grid-cols-2">
            {shown.map((b, i) => (
              <li key={b.id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
                <Link href={`/${lang}/customer/bookings/${b.id}`} className="card card-hover grid gap-3 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="num text-sm font-semibold text-muted">{b.reference}</span>
                    <StatusChip status={b.status} live={b.status === 'in_transit'}>
                      {t(`booking.status.${b.status}`)}
                    </StatusChip>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                      <Icon name="route" size={22} />
                    </span>
                    <p className="min-w-0 font-display text-lg font-semibold leading-tight text-ink">
                      {b.pickup_city} <span className="text-brand-500">→</span> {b.delivery_city}
                    </p>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-brand-50" aria-hidden>
                    <div className="h-full rounded-full bg-gradient-to-r from-brand-600 to-aqua-500 transition-[width] duration-700" style={{ width: `${progress(b.status)}%` }} />
                  </div>
                  <p className="flex items-center gap-1.5 text-sm text-muted">
                    <Icon name="clock" size={15} />
                    {t('bookings.collection', { date: formatDay(b.preferred_collection_date, lang), window: t(`request.windows.${b.preferred_window}`) })}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </UserShell>
  );
}

/** Decorative truck for the hero (no data). */
function HeroTruck() {
  return (
    <div className="relative h-32 w-56" aria-hidden>
      <div className="absolute inset-x-0 bottom-3 h-2 rounded-full bg-black/15 blur-sm" />
      <svg viewBox="0 0 220 120" className="absolute inset-0 h-full w-full animate-float">
        <rect x="8" y="22" width="122" height="66" rx="10" fill="#fff" />
        <rect x="20" y="34" width="44" height="10" rx="5" className="fill-brand-100" />
        <rect x="20" y="52" width="70" height="8" rx="4" className="fill-brand-100" />
        <path d="M130 44h42l26 26v18h-68z" className="fill-sun" />
        <path d="M142 52h26l16 16h-42z" className="fill-sun-100" />
        <circle cx="44" cy="92" r="14" className="fill-brand-900" />
        <circle cx="44" cy="92" r="6" className="fill-brand-200" />
        <circle cx="166" cy="92" r="14" className="fill-brand-900" />
        <circle cx="166" cy="92" r="6" className="fill-brand-200" />
      </svg>
    </div>
  );
}
