'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Avatar } from '@/components/app/ui';
import { BrandMark, Icon, type IconName } from '@/components/icons';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';
import { homeFor, recheckUserSession, useUserSession } from '@/lib/user-session';

type NavItem = { key: string; path: string; icon: IconName; phone?: boolean; fab?: boolean };

const NAV: Record<'customer' | 'driver', NavItem[]> = {
  customer: [
    { key: 'nav.customer.bookings', path: '/customer', icon: 'home', phone: true },
    { key: 'nav.customer.newRequest', path: '/customer/new', icon: 'plus', phone: true, fab: true },
    { key: 'nav.customer.support', path: '/support', icon: 'help', phone: true },
    { key: 'nav.customer.account', path: '/account', icon: 'user', phone: true },
  ],
  driver: [
    { key: 'nav.driver.status', path: '/driver', icon: 'home', phone: true },
    { key: 'nav.driver.jobs', path: '/driver/jobs', icon: 'search', phone: true },
    { key: 'nav.driver.bids', path: '/driver/bids', icon: 'list', phone: true },
    { key: 'nav.driver.deliveries', path: '/driver/deliveries', icon: 'truck', phone: true },
    { key: 'nav.customer.support', path: '/support', icon: 'help' },
    { key: 'nav.driver.account', path: '/account', icon: 'user', phone: true },
  ],
};

/**
 * Frame for the customer and driver website: sends signed-out visitors to sign-in and people of
 * another role to their own area. The database enforces the same rules whatever this page shows.
 * Without `role`, the page is shared (notifications, account, support) and follows the session.
 */
export function UserShell({
  role: wanted,
  active,
  path,
  title,
  subtitle,
  actions,
  hero,
  back,
  children,
}: {
  role?: 'customer' | 'driver';
  active: string;
  path: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** A curved green header (PageHero) shown above the content. */
  hero?: ReactNode;
  /** Back link (path after /[lang]). */
  back?: { href: string; label: string };
  children: ReactNode;
}) {
  const { lang, t } = useT();
  const router = useRouter();
  const session = useUserSession();
  const [unread, setUnread] = useState(0);
  const role = session.status === 'ready' && session.role !== 'admin' ? session.role : null;
  const ready = role !== null && (!wanted || wanted === role);

  useEffect(() => {
    if (session.status === 'signedOut') router.replace(`/${lang}/sign-in?next=${encodeURIComponent(path)}`);
    if (session.status === 'ready' && (session.role === 'admin' || (wanted && session.role !== wanted))) router.replace(`/${lang}${homeFor(session.role)}`);
  }, [session, wanted, lang, router, path]);

  const countUnread = useCallback(() => {
    createClient()
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .is('read_at', null)
      .then(({ count }) => setUnread(count ?? 0));
  }, []);
  useEffect(() => {
    if (ready) countUnread();
  }, [ready, countUnread]);
  useLiveRefresh(ready && session.status === 'ready' ? [{ table: 'notifications', filter: `user_id=eq.${session.userId}` }] : null, countUnread);

  if (!ready || session.status !== 'ready' || !role) {
    return (
      <main className="flex min-h-screen flex-1 items-center justify-center bg-wash" aria-busy="true">
        <span className="animate-pulse">
          <BrandMark size={52} />
        </span>
      </main>
    );
  }

  const items = NAV[role];
  const isActive = (p: string) => p === active;
  const signOut = async () => {
    await createClient().auth.signOut({ scope: 'local' });
    recheckUserSession();
    router.replace(`/${lang}/sign-in`);
  };
  const bell = (
    <Link
      href={`/${lang}/notifications`}
      aria-label={unread ? t('notifications.unread', { count: unread }) : t('notifications.title')}
      aria-current={active === '/notifications' ? 'page' : undefined}
      className="relative grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-ink-2 transition hover:border-brand-500 hover:text-brand-600"
    >
      <Icon name="bell" size={19} />
      {unread > 0 && (
        <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-sun px-1 text-center text-xs font-bold text-[#0f1a14] ring-2 ring-surface">{unread > 9 ? '9+' : unread}</span>
      )}
    </Link>
  );

  return (
    <div className="flex min-h-screen flex-1 bg-wash">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-surface/80 px-4 py-5 backdrop-blur lg:flex">
        <Link href={`/${lang}${homeFor(role)}`} className="flex items-center gap-2.5 px-2 font-display text-lg font-bold text-ink">
          <BrandMark size={38} />
          <span className="leading-tight">{t('app.name')}</span>
        </Link>
        <p className="mt-6 px-3 text-xs font-semibold uppercase tracking-wider text-muted">{t(`role.${role}`)}</p>
        <nav aria-label={t(`role.${role}`)} className="mt-2 grid gap-1">
          {items.map((item) => (
            <Link
              key={item.path}
              href={`/${lang}${item.path}`}
              aria-current={isActive(item.path) ? 'page' : undefined}
              className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                isActive(item.path) ? 'bg-brand-600 text-white shadow-[0_8px_20px_-10px_rgb(14_138_65/0.9)]' : 'text-ink-2 hover:bg-brand-50 hover:text-brand-700'
              }`}
            >
              <Icon name={item.icon} size={19} />
              {t(item.key)}
            </Link>
          ))}
        </nav>
        <div className="mt-auto grid gap-3">
          <div className="flex items-center gap-3 rounded-2xl bg-canvas p-3">
            <Avatar name={session.name || session.email} size={38} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{session.name || session.email}</p>
              <p className="truncate text-xs text-muted">{t(`role.${role}`)}</p>
            </div>
          </div>
          <button type="button" onClick={signOut} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-2 transition hover:bg-danger-100 hover:text-danger">
            <Icon name="logout" size={19} />
            {t('auth.signOut')}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-line/70 bg-surface/80 backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
            <Link href={`/${lang}${homeFor(role)}`} className="flex items-center gap-2 font-display font-bold text-ink lg:hidden">
              <BrandMark size={34} />
              <span className="hidden sm:inline">{t('app.name')}</span>
            </Link>
            <div className="ml-auto flex items-center gap-2">
              <div className="hidden md:block">
                <LanguageSwitcher current={lang} path={path} label={t('language.label')} />
              </div>
              <div className="md:hidden">
                <LanguageSwitcher current={lang} path={path} label={t('language.label')} variant="menu" />
              </div>
              {bell}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 sm:pt-7 lg:pb-12">
          {back && (
            <Link href={`/${lang}${back.href}`} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition hover:text-brand-600">
              <Icon name="arrowLeft" size={16} />
              {back.label}
            </Link>
          )}
          {hero}
          {(title || actions) && (
            <div className={`mb-6 flex flex-wrap items-end justify-between gap-3 ${hero ? 'mt-6' : ''}`}>
              <div className="min-w-0">
                {title && <h1 className="animate-rise font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>}
                {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
              </div>
              {actions}
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Phone bottom navigation */}
      <nav
        aria-label={t(`role.${role}`)}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl lg:hidden"
      >
        <ul className="mx-auto flex max-w-lg items-end justify-around">
          {items
            .filter((i) => i.phone)
            .map((item) =>
              item.fab ? (
                <li key={item.path} className="-mt-7">
                  <Link
                    href={`/${lang}${item.path}`}
                    aria-label={t(item.key)}
                    aria-current={isActive(item.path) ? 'page' : undefined}
                    className="grid h-14 w-14 place-items-center rounded-full bg-hero text-white shadow-[0_12px_24px_-8px_rgb(14_138_65/0.9)] ring-4 ring-surface transition active:scale-95"
                  >
                    <Icon name="plus" size={26} strokeWidth={2.5} />
                  </Link>
                </li>
              ) : (
                <li key={item.path}>
                  <Link
                    href={`/${lang}${item.path}`}
                    aria-current={isActive(item.path) ? 'page' : undefined}
                    className={`flex min-w-16 flex-col items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-semibold transition ${isActive(item.path) ? 'text-brand-600' : 'text-muted'}`}
                  >
                    <span className={`grid h-8 w-12 place-items-center rounded-full transition ${isActive(item.path) ? 'bg-brand-50' : ''}`}>
                      <Icon name={item.icon} size={21} />
                    </span>
                    {t(item.key)}
                  </Link>
                </li>
              ),
            )}
        </ul>
      </nav>
    </div>
  );
}

/** The signed-in customer's or driver's role (null while loading, signed out, or for staff). */
export function useSignedInRole(): 'customer' | 'driver' | null {
  const session = useUserSession();
  return session.status === 'ready' && session.role !== 'admin' ? session.role : null;
}

/**
 * Curved green welcome header (docs/DESIGN.md): gradient, faint circles, a soft wave at the bottom.
 */
export function PageHero({ eyebrow, title, body, children, aside }: { eyebrow?: ReactNode; title: ReactNode; body?: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  return (
    <section className="bg-hero hero-circles animate-rise relative overflow-hidden rounded-[1.75rem] px-6 pb-12 pt-7 shadow-lift sm:px-9 sm:pt-9">
      <div className="hero-dots pointer-events-none absolute inset-0 opacity-40" aria-hidden />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0 max-w-xl">
          {eyebrow && <p className="text-sm font-semibold text-white/80">{eyebrow}</p>}
          <h1 className="mt-1 font-display text-2xl font-bold leading-tight text-white sm:text-3xl">{title}</h1>
          {body && <p className="mt-2 text-sm text-white/85 sm:text-base">{body}</p>}
          {children && <div className="mt-5 flex flex-wrap gap-3">{children}</div>}
        </div>
        {aside && <div className="relative hidden sm:block">{aside}</div>}
      </div>
      <svg aria-hidden viewBox="0 0 1200 80" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-14 w-full text-white">
        <path d="M0 80V40C200 4 400 4 600 30s400 40 600 4v46z" fill="currentColor" opacity="0.08" />
        <path d="M0 80V56c260-34 470-30 640-8s380 24 560-6v38z" fill="currentColor" opacity="0.12" />
      </svg>
    </section>
  );
}
