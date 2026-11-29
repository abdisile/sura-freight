'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { useUnread } from '@/components/app/shell-context';
import { CountUp, toneFor } from '@/components/app/ui';
import { Icon, type IconName } from '@/components/icons';
import { useNow } from '@/lib/clock';
import { useT } from '@/lib/i18n-client';
import { useUserSession } from '@/lib/user-session';

/*
 * Building blocks of the customer and driver home pages, mirroring the app's home screen: a blue
 * header with the person, one white summary card over its edge, four quick actions, compact rows.
 */

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || '•';

/** Blue rounded header: avatar (to the account page), greeting with the first name, and the bell. */
export function HomeHeader({ children }: { children: ReactNode }) {
  const { lang, t } = useT();
  const session = useUserSession();
  const unread = useUnread();
  const now = useNow();
  const fullName = session.status === 'ready' ? session.name : '';
  const firstName = fullName.split(/\s+/)[0] ?? '';
  const hour = new Date(now || 0).getHours();
  const part = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  return (
    <section className="bg-hero hero-circles animate-rise relative overflow-hidden rounded-b-[2rem] rounded-t-[1.25rem] px-5 pb-16 pt-5 shadow-lift sm:px-8 sm:pb-20 sm:pt-7">
      <div className="hero-dots pointer-events-none absolute inset-0 opacity-30" aria-hidden />
      <div className="pointer-events-none absolute -bottom-28 -right-16 h-72 w-72 rounded-full bg-aqua-400/35 blur-3xl" aria-hidden />
      <div className="relative flex items-center gap-3">
        <Link
          href={`/${lang}/account`}
          aria-label={t('nav.customer.account')}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/20 font-display text-base font-bold text-white ring-2 ring-white/30 transition hover:bg-white/30"
        >
          {initialsOf(fullName)}
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-white/80">{now ? t(`web.greeting.${part}`) : t('web.helloAnon')}</p>
          <p className="truncate font-display text-2xl font-bold leading-tight text-white">{firstName || t('web.helloAnon')}</p>
        </div>
        <Link
          href={`/${lang}/notifications`}
          aria-label={unread ? t('notifications.unread', { count: unread }) : t('notifications.title')}
          className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/25 transition hover:bg-white/25"
        >
          <Icon name="bell" size={20} />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-sun px-1 text-center text-xs font-bold text-[#451a03] ring-2 ring-[#1f5bf0]">{unread > 9 ? '9+' : unread}</span>
          )}
        </Link>
      </div>
      <div className="relative mt-6 max-w-2xl">{children}</div>
    </section>
  );
}

/** A white, search-style button in the header that opens a form or list. */
export function HeroSearchLink({ href, label, icon }: { href: string; label: string; icon: IconName }) {
  return (
    <Link
      href={href}
      className="group mt-4 flex w-full max-w-xl items-center gap-3 rounded-2xl bg-surface p-2 pr-4 text-left shadow-lift ring-1 ring-black/5 transition duration-300 hover:-translate-y-0.5"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-white">
        <Icon name={icon} size={20} strokeWidth={2.5} />
      </span>
      <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-muted">{label}</span>
      <Icon name="arrowRight" size={18} className="shrink-0 text-brand-600 transition group-hover:translate-x-0.5" />
    </Link>
  );
}

/** One white card with three numbers side by side (real counts only), separated by thin lines. */
export function SummaryCard({ label, stats }: { label: string; stats: { label: string; value: number | null }[] }) {
  return (
    <section aria-label={label} className="card grid grid-cols-3 divide-x divide-line py-4 sm:py-5">
      {stats.map((s) => (
        <div key={s.label} className="flex min-w-0 flex-col items-center gap-1 px-2 text-center">
          <span className="font-display text-2xl font-bold leading-none text-ink sm:text-3xl">
            {s.value === null ? <span className="skeleton inline-block h-7 w-10 align-middle" /> : <CountUp value={s.value} />}
          </span>
          <span className="text-xs font-medium leading-tight text-muted sm:text-sm">{s.label}</span>
        </div>
      ))}
    </section>
  );
}

const TINT = {
  blue: 'bg-brand-50 text-brand-600',
  amber: 'bg-sun-100 text-sun-ink',
  green: 'bg-success-100 text-success-ink',
  aqua: 'bg-aqua-50 text-aqua-700',
} as const;

/** Four quick actions as tinted circles with labels (blue, amber, green, aqua). */
export function QuickActions({ label, items }: { label: string; items: { href: string; label: string; icon: IconName; tint: keyof typeof TINT; badge?: number }[] }) {
  return (
    <nav aria-label={label} className="grid grid-cols-4 gap-1 lg:rounded-2xl lg:border lg:border-line lg:bg-surface lg:p-4 lg:shadow-soft">
      {items.map((item) => (
        <Link key={item.href} href={item.href} className="group flex min-w-0 flex-col items-center gap-2 rounded-2xl px-1 py-2 text-center">
          <span className={`relative grid h-14 w-14 place-items-center rounded-full transition duration-300 group-hover:-translate-y-0.5 group-hover:shadow-soft ${TINT[item.tint]}`}>
            <Icon name={item.icon} size={24} />
            {!!item.badge && (
              <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-primary px-1.5 text-center text-xs font-bold text-white ring-2 ring-surface">{item.badge > 9 ? '9+' : item.badge}</span>
            )}
          </span>
          <span className="max-w-full text-xs font-semibold leading-tight text-ink-2 sm:text-sm">{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

const ROW_TINT = {
  wait: 'bg-sun-100 text-sun-ink',
  move: 'bg-brand-50 text-brand-600',
  done: 'bg-success-100 text-success-ink',
  problem: 'bg-danger-100 text-danger',
  idle: 'bg-brand-50 text-muted',
} as const;

/** A compact list row: tinted icon (by status), bold title, muted second line, small chip(s). */
export function ListRow({ href, icon, status, title, detail, chip }: { href: string; icon: IconName; status: string; title: ReactNode; detail: ReactNode; chip: ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-brand-50/60 sm:gap-4 sm:px-5">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${ROW_TINT[toneFor(status)]}`}>
        <Icon name={icon} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{title}</span>
        <span className="block truncate text-sm text-muted">{detail}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5">{chip}</span>
    </Link>
  );
}
