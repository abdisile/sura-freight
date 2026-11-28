'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';
import { homeFor, recheckUserSession, useUserSession } from '@/lib/user-session';

const NAV = {
  customer: [
    { key: 'nav.customer.bookings', path: '/customer' },
    { key: 'nav.customer.newRequest', path: '/customer/new' },
  ],
  driver: [
    { key: 'nav.driver.status', path: '/driver' },
    { key: 'nav.driver.jobs', path: '/driver/jobs' },
    { key: 'nav.driver.bids', path: '/driver/bids' },
    { key: 'nav.driver.deliveries', path: '/driver/deliveries' },
  ],
};

/**
 * Frame for the customer and driver website: sends signed-out visitors to sign-in and people of
 * another role to their own area. The database enforces the same rules whatever this page shows.
 */
export function UserShell({ role, active, path, title, children }: { role: 'customer' | 'driver'; active: string; path: string; title?: ReactNode; children: ReactNode }) {
  const { lang, t } = useT();
  const router = useRouter();
  const session = useUserSession();
  const [unread, setUnread] = useState(0);
  const ready = session.status === 'ready' && session.role === role;

  useEffect(() => {
    if (session.status === 'signedOut') router.replace(`/${lang}/sign-in?next=${encodeURIComponent(path)}`);
    if (session.status === 'ready' && session.role !== role) router.replace(`/${lang}${homeFor(session.role)}`);
  }, [session, role, lang, router, path]);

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
  useLiveRefresh(ready ? [{ table: 'notifications', filter: `user_id=eq.${session.userId}` }] : null, countUnread);

  if (!ready) return <main className="min-h-screen flex-1" aria-busy="true" />;

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-background/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <Link href={`/${lang}${homeFor(role)}`} className="flex items-center gap-2 font-display text-lg font-bold">
            <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-coral text-navy">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
              </svg>
            </span>
            {t('app.name')}
          </Link>
          <nav aria-label={t(`role.${role}`)} className="order-3 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
            {NAV[role].map((item) => (
              <Link
                key={item.path}
                href={`/${lang}${item.path}`}
                aria-current={item.path === active ? 'page' : undefined}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold ${item.path === active ? 'bg-coral text-navy' : 'hover:bg-foreground/[0.06]'}`}
              >
                {t(item.key)}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <Link
              href={`/${lang}/notifications`}
              aria-label={unread ? t('notifications.unread', { count: unread }) : t('notifications.title')}
              className="relative grid h-10 w-10 place-items-center rounded-full border border-line hover:bg-foreground/[0.06]"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              {unread > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-coral px-1 text-center text-xs font-bold text-navy">{unread > 9 ? '9+' : unread}</span>}
            </Link>
            <LanguageSwitcher current={lang} path={path} label={t('language.label')} />
            <button
              type="button"
              onClick={async () => {
                await createClient().auth.signOut({ scope: 'local' });
                recheckUserSession();
                router.replace(`/${lang}/sign-in`);
              }}
              className="rounded-full border border-line px-3.5 py-1.5 text-sm font-semibold hover:bg-foreground/[0.06]"
            >
              {t('auth.signOut')}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {title && <h1 className="mb-6 font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>}
        {children}
      </main>
    </div>
  );
}

/** Same frame for pages any signed-in customer or driver can open (notifications). */
export function useSignedInRole(): 'customer' | 'driver' | null {
  const session = useUserSession();
  return session.status === 'ready' && session.role !== 'admin' ? session.role : null;
}
