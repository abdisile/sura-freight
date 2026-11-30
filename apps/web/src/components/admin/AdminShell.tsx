'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { DashboardFrame, PageHeader, type Crumb } from '@/components/app/Dashboard';
import { UnderHero } from '@/components/app/PageHero';
import { BrandMark, type IconName } from '@/components/icons';
import { adminPathFor, recheckAdminSession, useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';
import { forgetStaffPermissions, useStaffPermissions, type StaffPermission } from '@/lib/staff-permissions';

type NavItem = { key: string; path: string; icon: IconName; needs?: StaffPermission };

/** Staff areas, grouped. Items needing a permission show only to staff who have it. */
const GROUPS: { key: string; items: NavItem[] }[] = [
  {
    key: 'overview',
    items: [
      { key: 'dashboard', path: '', icon: 'chart' },
      { key: 'activity', path: '/activity', icon: 'activity' },
    ],
  },
  {
    key: 'operations',
    items: [
      { key: 'shipments', path: '/shipments', icon: 'package' },
      { key: 'jobs', path: '/shipments?status=bidding_open', icon: 'route' },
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
 * Frame for every staff page: opens only for an admin with a verified authenticator code (aal2),
 * otherwise sends them to the right sign-in step. The database enforces the same rule regardless.
 */
export function AdminShell({
  active,
  title,
  subtitle,
  path,
  actions,
  crumb,
  children,
}: {
  active: string;
  title: string;
  subtitle?: string;
  /** Path after /<lang>/admin, used by the language switcher. */
  path: string;
  actions?: ReactNode;
  /** The last breadcrumb on a detail page (a reference, a driver's name). */
  crumb?: string;
  children: ReactNode;
}) {
  const { lang, t } = useT();
  const router = useRouter();
  const session = useAdminSession();
  const permissions = useStaffPermissions(session.status === 'ready');

  useEffect(() => {
    if (session.status !== 'loading' && session.status !== 'ready') {
      router.replace(`/${lang}${adminPathFor(session) ?? '/admin'}`);
    }
  }, [session, lang, router]);

  if (session.status !== 'ready') {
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
    forgetStaffPermissions();
    recheckAdminSession();
    router.replace(`/${lang}/staff/sign-in`);
  };
  const visible = (item: NavItem) => !item.needs || (permissions ?? []).includes(item.needs);
  const href = (item: NavItem) => `/${lang}/admin${item.path}`;

  const group = GROUPS.find((g) => g.items.some((i) => i.key === active));
  const item = group?.items.find((i) => i.key === active);
  const crumbs: Crumb[] = [{ label: t('role.admin'), href: `/${lang}/admin` }];
  if (group) crumbs.push({ label: t(`admin.navGroups.${group.key}`) });
  if (item) crumbs.push({ label: t(`admin.nav.${item.key}`), href: href(item) });
  if (crumb) crumbs.push({ label: crumb });

  return (
    <DashboardFrame
      roleLabel={t('role.admin')}
      nav={GROUPS.map((g) => ({
        key: g.key,
        label: t(`admin.navGroups.${g.key}`),
        items: g.items.filter(visible).map((i) => ({ key: i.key, href: href(i), label: t(`admin.nav.${i.key}`), icon: i.icon, active: i.key === active })),
      }))}
      user={{ name: session.name, email: session.email }}
      onSignOut={signOut}
      crumbs={crumbs}
      switcherPath={`/admin${path}`}
      wide
    >
      <PageHeader title={title} subtitle={subtitle} actions={actions} />
      <UnderHero>{children}</UnderHero>
    </DashboardFrame>
  );
}
