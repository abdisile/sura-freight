'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { DashboardFrame, PageHeader, type Crumb, type DashNavGroup } from '@/components/app/Dashboard';
import { HeroBack, UnderHero } from '@/components/app/PageHero';
import { UnreadContext } from '@/components/app/shell-context';
import { BrandMark, Icon, type IconName } from '@/components/icons';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';
import { homeFor, recheckUserSession, useUserSession } from '@/lib/user-session';

type NavItem = { key: string; path: string; icon: IconName };

/** Each role's sidebar: the work first, then their account and help. */
const NAV: Record<'customer' | 'driver', { main: NavItem[]; account: NavItem[] }> = {
  customer: {
    main: [
      { key: 'nav.customer.bookings', path: '/customer', icon: 'home' },
      { key: 'notifications.title', path: '/notifications', icon: 'bell' },
    ],
    account: [
      { key: 'nav.customer.support', path: '/support', icon: 'help' },
      { key: 'nav.customer.account', path: '/account', icon: 'user' },
    ],
  },
  driver: {
    main: [
      { key: 'web.shell.overview', path: '/driver', icon: 'home' },
      { key: 'nav.driver.jobs', path: '/driver/jobs', icon: 'search' },
      { key: 'nav.driver.bids', path: '/driver/bids', icon: 'list' },
      { key: 'nav.driver.deliveries', path: '/driver/deliveries', icon: 'truck' },
    ],
    account: [
      { key: 'driver.steps.documents', path: '/driver/documents', icon: 'file' },
      { key: 'notifications.title', path: '/notifications', icon: 'bell' },
      { key: 'nav.customer.support', path: '/support', icon: 'help' },
      { key: 'nav.driver.account', path: '/account', icon: 'user' },
    ],
  },
};

/**
 * Frame for the customer and driver website: sends signed-out visitors to sign-in and people of
 * another role to their own area. The database enforces the same rules whatever this page shows.
 * Without `role`, the page is shared (notifications, account, support) and follows the session.
 * Pages give either a banner (`hero`) or a title, subtitle and actions for a plain page header.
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
  crumb,
  children,
}: {
  role?: 'customer' | 'driver';
  active: string;
  path: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** A banner (PageHero) instead of the plain page header. */
  hero?: ReactNode;
  /** Back link (path after /[lang]). */
  back?: { href: string; label: string };
  /** The last breadcrumb, when the title is not plain text (a booking reference, a job code). */
  crumb?: string;
  /** Older pages pass this; the bell is always in the top bar now. */
  bellInHero?: boolean;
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

  const signOut = async () => {
    await createClient().auth.signOut({ scope: 'local' });
    recheckUserSession();
    router.replace(`/${lang}/sign-in`);
  };

  const toItem = (item: NavItem) => ({
    key: item.path,
    href: `/${lang}${item.path}`,
    label: t(item.key),
    icon: item.icon,
    active: item.path === active,
    badge: item.path === '/notifications' ? unread : undefined,
  });
  const groups: DashNavGroup[] = [
    { key: 'main', items: NAV[role].main.map(toItem) },
    { key: 'account', label: t('web.shell.yourAccount'), items: NAV[role].account.map(toItem) },
  ];

  // Breadcrumb: role home › section (or the back link's page) › this page.
  const home = NAV[role].main[0]!;
  const section = [...NAV[role].main, ...NAV[role].account].find((i) => i.path === active);
  const crumbs: Crumb[] = [{ label: t(`role.${role}`), href: `/${lang}${home.path}` }];
  if (back) crumbs.push({ label: back.label, href: `/${lang}${back.href}` });
  else if (section) crumbs.push({ label: t(section.key), href: `/${lang}${section.path}` });
  const last = crumb ?? (typeof title === 'string' && title !== crumbs[crumbs.length - 1]?.label ? title : undefined);
  if (last) crumbs.push({ label: last });

  const bell = (
    <Link
      href={`/${lang}/notifications`}
      aria-label={unread ? t('notifications.unread', { count: unread }) : t('notifications.title')}
      aria-current={active === '/notifications' ? 'page' : undefined}
      className="relative grid h-10 w-10 place-items-center rounded-full text-ink-2 transition hover:bg-ink/7 hover:text-ink"
    >
      <Icon name="bell" size={19} />
      {unread > 0 && (
        <span className="num absolute right-0.5 top-0.5 min-w-[1.15rem] rounded-full bg-sun px-1 text-center text-[11px] font-bold leading-[1.15rem] text-[#451a03] ring-2 ring-surface">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  );

  return (
    <DashboardFrame
      roleLabel={t(`role.${role}`)}
      nav={groups}
      cta={role === 'customer' ? { href: `/${lang}/customer/new`, label: t('nav.customer.newRequest'), icon: 'plus', active: active === '/customer/new' } : undefined}
      user={{ name: session.name, email: session.email }}
      accountItems={[
        { key: 'account', href: `/${lang}/account`, label: t('nav.customer.account'), icon: 'user' },
        { key: 'notifications', href: `/${lang}/notifications`, label: t('notifications.title'), icon: 'bell' },
        { key: 'support', href: `/${lang}/support`, label: t('nav.customer.support'), icon: 'help' },
      ]}
      onSignOut={signOut}
      crumbs={crumbs}
      switcherPath={path}
      extras={bell}
    >
      <UnreadContext.Provider value={unread}>
        <HeroBack.Provider value={back ? { href: `/${lang}${back.href}`, label: back.label } : null}>
          {hero ?? <PageHeader title={title ?? ''} subtitle={subtitle} actions={actions} back={back ? { href: `/${lang}${back.href}`, label: back.label } : null} />}
        </HeroBack.Provider>
        <UnderHero>{children}</UnderHero>
      </UnreadContext.Provider>
    </DashboardFrame>
  );
}

/** The signed-in customer's or driver's role (null while loading, signed out, or for staff). */
export function useSignedInRole(): 'customer' | 'driver' | null {
  const session = useUserSession();
  return session.status === 'ready' && session.role !== 'admin' ? session.role : null;
}

export { PageHero } from '@/components/app/PageHero';
