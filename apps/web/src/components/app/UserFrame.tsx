'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { DashboardFrame, type Crumb, type DashNavGroup } from '@/components/app/Dashboard';
import { useFramePath } from '@/components/app/frame-path';
import { PageMetaProvider, usePageMetaState } from '@/components/app/page-meta';
import { UnreadContext } from '@/components/app/shell-context';
import { Icon, type IconName } from '@/components/icons';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';
import { homeFor, recheckUserSession, useUserSession } from '@/lib/user-session';

type NavItem = { key: string; path: string; icon: IconName };
type Role = 'customer' | 'driver';

/** Each role's sidebar: the work first, then their account and help. */
const NAV: Record<Role, { main: NavItem[]; account: NavItem[] }> = {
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
 * The customer and driver frame around every signed-in page (app/[lang]/(app)/layout.tsx). It stays
 * mounted while people move between pages, so the menu, the top bar and the unread count never
 * reload: only the page inside changes. /customer/… is for customers and /driver/… for drivers;
 * notifications, account and support follow the signed-in person's role. Signed-out visitors go to
 * sign-in, people of another role to their own area; until the session is known the frame shows
 * placeholders and pages load nothing of their own. The database enforces the same rules.
 */
export function UserFrame({ children }: { children: ReactNode }) {
  const { lang, t } = useT();
  const router = useRouter();
  const session = useUserSession();
  const [pathname, pathReporter] = useFramePath();
  const [unread, setUnread] = useState(0);
  const [meta, setMeta] = usePageMetaState();

  const path = pathname ? pathname.slice(`/${lang}`.length) || '/' : '';
  const wanted: Role | null = path.startsWith('/customer') ? 'customer' : path.startsWith('/driver') ? 'driver' : null;
  const role: Role | null = session.status === 'ready' && session.role !== 'admin' ? session.role : null;
  const ready = role !== null && (!wanted || wanted === role);
  const userId = ready && session.status === 'ready' ? session.userId : null;

  useEffect(() => {
    if (!path) return;
    if (session.status === 'signedOut') router.replace(`/${lang}/sign-in?next=${encodeURIComponent(path)}`);
    if (session.status === 'ready' && (session.role === 'admin' || (wanted && session.role !== wanted))) router.replace(`/${lang}${homeFor(session.role)}`);
  }, [session, wanted, lang, router, path]);

  const countUnread = useCallback(() => {
    createClient()
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .is('read_at', null)
      .then(({ count, error }) => {
        if (!error) setUnread(count ?? 0);
      });
  }, []);
  useEffect(() => {
    if (userId) countUnread();
  }, [countUnread, userId]);
  useLiveRefresh(userId ? [{ table: 'notifications', filter: `user_id=eq.${userId}` }] : null, countUnread);

  const signOut = async () => {
    await createClient().auth.signOut({ scope: 'local' });
    recheckUserSession();
    router.replace(`/${lang}/sign-in`);
  };

  // While the session is checked, show the menu of the area in the address (shared pages: none yet).
  const navRole = ready ? role : wanted;
  const items = navRole ? [...NAV[navRole].main, ...NAV[navRole].account] : [];
  // The highlighted item: the page's own choice, else the menu entry the address starts with.
  const fromPath = items.filter((i) => path === i.path || path.startsWith(`${i.path}/`)).sort((a, b) => b.path.length - a.path.length)[0]?.path;
  const active = meta?.active ?? fromPath ?? '';

  const toItem = (item: NavItem) => ({
    key: item.path,
    href: `/${lang}${item.path}`,
    label: t(item.key),
    icon: item.icon,
    active: item.path === active,
    badge: item.path === '/notifications' ? unread : undefined,
  });
  const groups: DashNavGroup[] = navRole
    ? [
        { key: 'main', items: NAV[navRole].main.map(toItem) },
        { key: 'account', label: t('web.shell.yourAccount'), items: NAV[navRole].account.map(toItem) },
      ]
    : [];

  // Breadcrumb: role home › section (or the page's parent) › this page.
  const crumbs: Crumb[] = [];
  if (navRole) {
    const home = NAV[navRole].main[0]!;
    const section = items.find((i) => i.path === active);
    crumbs.push({ label: t(`role.${navRole}`), href: `/${lang}${home.path}` });
    if (meta?.back) crumbs.push({ label: meta.back.label, href: `/${lang}${meta.back.href}` });
    else if (section && section !== home) crumbs.push({ label: t(section.key), href: `/${lang}${section.path}` });
    if (meta?.crumb && meta.crumb !== crumbs[crumbs.length - 1]?.label) crumbs.push({ label: meta.crumb });
  }

  const bell = (
    <Link
      href={`/${lang}/notifications`}
      aria-label={unread ? t('notifications.unread', { count: unread }) : t('notifications.title')}
      aria-current={active === '/notifications' ? 'page' : undefined}
      className="relative grid h-10 w-10 place-items-center rounded-full text-ink-2 transition-colors hover:bg-hover hover:text-ink"
    >
      <Icon name="bell" size={19} />
      {unread > 0 && (
        <span className="num absolute right-0.5 top-0.5 min-w-[1.15rem] rounded-full bg-primary px-1 text-center text-[11px] font-semibold leading-[1.15rem] text-white ring-2 ring-surface">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  );

  return (
    <PageMetaProvider value={setMeta}>
      {pathReporter}
      <UnreadContext.Provider value={unread}>
        <DashboardFrame
          roleLabel={navRole ? t(`role.${navRole}`) : ''}
          nav={groups}
          cta={navRole === 'customer' ? { href: `/${lang}/customer/new`, label: t('nav.customer.newRequest'), icon: 'plus', active: path === '/customer/new' } : undefined}
          user={ready && session.status === 'ready' ? { name: session.name, email: session.email } : null}
          accountItems={[
            { key: 'account', href: `/${lang}/account`, label: t('nav.customer.account'), icon: 'user' },
            { key: 'notifications', href: `/${lang}/notifications`, label: t('notifications.title'), icon: 'bell' },
            { key: 'support', href: `/${lang}/support`, label: t('nav.customer.support'), icon: 'help' },
          ]}
          onSignOut={signOut}
          crumbs={crumbs}
          switcherPath={path === '/' ? '' : path}
          extras={ready ? bell : null}
        >
          {children}
        </DashboardFrame>
      </UnreadContext.Provider>
    </PageMetaProvider>
  );
}
