'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { StaffBell, StaffInboxProvider, useStaffInbox } from '@/components/admin/StaffInbox';
import { DashboardFrame, type Crumb } from '@/components/app/Dashboard';
import { useFramePath } from '@/components/app/frame-path';
import { PageMetaProvider, usePageMetaState } from '@/components/app/page-meta';
import type { IconName } from '@/components/icons';
import { adminPathFor, recheckAdminSession, useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';
import { forgetStaffPermissions, useStaffPermissions, type StaffPermission } from '@/lib/staff-permissions';

type NavItem = { key: string; path: string; icon: IconName; needs?: StaffPermission; unread?: boolean };

/** Staff areas, grouped. Items needing a permission show only to staff who have it. */
const GROUPS: { key: string; items: NavItem[] }[] = [
  {
    key: 'overview',
    items: [
      { key: 'dashboard', path: '', icon: 'chart' },
      { key: 'notifications', path: '/notifications', icon: 'bell', unread: true },
      { key: 'activity', path: '/activity', icon: 'activity' },
    ],
  },
  {
    key: 'operations',
    items: [
      { key: 'shipments', path: '/shipments', icon: 'package' },
      { key: 'jobs', path: '/shipments?view=bidding', icon: 'route' },
      { key: 'drivers', path: '/drivers', icon: 'truck' },
    ],
  },
  {
    key: 'money',
    items: [
      { key: 'payments', path: '/payments', icon: 'card' },
      { key: 'payouts', path: '/payouts', icon: 'wallet' },
    ],
  },
  {
    key: 'administration',
    items: [
      { key: 'staff', path: '/staff', icon: 'users', needs: 'manage_staff' },
      { key: 'settings', path: '/settings', icon: 'settings', needs: 'manage_settings' },
    ],
  },
];

/**
 * The staff console around every staff page (app/[lang]/admin/(console)/layout.tsx). It stays
 * mounted while staff move between pages, so the menu, the top bar and the notification count never
 * reload: only the page inside changes, with a skeleton (loading.tsx) while it arrives.
 *
 * Only an admin with a verified authenticator code (aal2) gets past it: anyone else is sent to the
 * right sign-in step, and until the session is known the frame shows placeholders and the pages
 * load nothing (they wait for `ready`). The database enforces the same rule on every read and action.
 */
export function AdminFrame({ children }: { children: ReactNode }) {
  const { lang } = useT();
  const router = useRouter();
  const session = useAdminSession();

  useEffect(() => {
    if (session.status !== 'loading' && session.status !== 'ready') {
      router.replace(`/${lang}${adminPathFor(session) ?? '/admin'}`);
    }
  }, [session, lang, router]);

  const ready = session.status === 'ready';
  return (
    <StaffInboxProvider userId={ready ? session.userId : null}>
      <Console user={ready ? { name: session.name, email: session.email } : null}>{children}</Console>
    </StaffInboxProvider>
  );
}

function Console({ user, children }: { user: { name: string; email: string } | null; children: ReactNode }) {
  const { lang, t } = useT();
  const router = useRouter();
  const [pathname, pathReporter] = useFramePath();
  const permissions = useStaffPermissions(!!user);
  const { unread } = useStaffInbox();
  const [meta, setMeta] = usePageMetaState();

  const signOut = async () => {
    await createClient().auth.signOut({ scope: 'local' });
    forgetStaffPermissions();
    recheckAdminSession();
    router.replace(`/${lang}/staff/sign-in`);
  };
  const visible = (item: NavItem) => !item.needs || (permissions ?? []).includes(item.needs);
  const href = (item: NavItem) => `/${lang}/admin${item.path}`;

  // The section comes from the address (/admin/<section>/…); a page may say otherwise (the bidding view).
  const section = pathname ? (pathname.slice(`/${lang}/admin`.length).split('/')[1] ?? '') || 'dashboard' : null;
  const active = meta?.active ?? section;
  const group = GROUPS.find((g) => g.items.some((i) => i.key === active));
  const item = group?.items.find((i) => i.key === active);
  const crumbs: Crumb[] = [{ label: t('role.admin'), href: `/${lang}/admin` }];
  if (group) crumbs.push({ label: t(`admin.navGroups.${group.key}`) });
  if (item) crumbs.push({ label: t(`admin.nav.${item.key}`), href: href(item) });
  if (meta?.crumb && meta.crumb !== crumbs[crumbs.length - 1]?.label) crumbs.push({ label: meta.crumb });

  return (
    <PageMetaProvider value={setMeta}>
      {pathReporter}
      <DashboardFrame
        roleLabel={t('role.admin')}
        nav={GROUPS.map((g) => ({
          key: g.key,
          label: t(`admin.navGroups.${g.key}`),
          items: g.items.filter(visible).map((i) => ({
            key: i.key,
            href: href(i),
            label: t(`admin.nav.${i.key}`),
            icon: i.icon,
            active: i.key === active,
            badge: i.unread ? unread : undefined,
          })),
        }))}
        user={user}
        onSignOut={signOut}
        crumbs={crumbs}
        switcherPath={pathname.slice(`/${lang}`.length)}
        extras={user ? <StaffBell /> : null}
        wide
      >
        {children}
      </DashboardFrame>
    </PageMetaProvider>
  );
}
