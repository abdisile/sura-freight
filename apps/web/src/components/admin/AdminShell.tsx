'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { Avatar } from '@/components/app/ui';
import { BrandMark, Icon, type IconName } from '@/components/icons';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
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
  children,
}: {
  active: string;
  title: string;
  subtitle?: string;
  /** Path after /<lang>/admin, used by the language switcher. */
  path: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { lang, t } = useT();
  const router = useRouter();
  const session = useAdminSession();
  const [signingOut, setSigningOut] = useState(false);
  const permissions = useStaffPermissions(session.status === 'ready');

  useEffect(() => {
    if (session.status !== 'loading' && session.status !== 'ready') {
      router.replace(`/${lang}/admin${adminPathFor(session) ?? ''}`);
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
    setSigningOut(true);
    await createClient().auth.signOut({ scope: 'local' });
    forgetStaffPermissions();
    recheckAdminSession();
    setSigningOut(false);
    router.replace(`/${lang}/admin/sign-in`);
  };
  const visible = (item: NavItem) => !item.needs || (permissions ?? []).includes(item.needs);
  const link = (item: NavItem, compact = false) => (
    <Link
      key={item.key}
      href={`/${lang}/admin${item.path}`}
      aria-current={item.key === active ? 'page' : undefined}
      className={`flex items-center gap-3 whitespace-nowrap rounded-xl text-sm font-semibold transition ${compact ? 'px-3.5 py-2' : 'px-3 py-2.5'} ${
        item.key === active ? 'bg-brand-600 text-white shadow-[0_8px_20px_-10px_rgb(var(--glow)/0.9)]' : 'text-ink-2 hover:bg-brand-50 hover:text-brand-700'
      }`}
    >
      <Icon name={item.icon} size={compact ? 17 : 19} />
      {t(`admin.nav.${item.key}`)}
    </Link>
  );

  return (
    <div className="flex min-h-screen flex-1 bg-wash">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-line bg-surface/85 px-4 py-5 backdrop-blur lg:flex">
        <Link href={`/${lang}/admin`} className="flex items-center gap-2.5 px-2 font-display text-lg font-bold text-ink">
          <BrandMark size={38} />
          <span className="leading-tight">
            {t('app.name')}
            <span className="block text-xs font-semibold text-brand-600">{t('role.admin')}</span>
          </span>
        </Link>
        <nav aria-label={t('admin.dashboard')} className="mt-6 grid gap-5">
          {GROUPS.map((group) => {
            const items = group.items.filter(visible);
            if (!items.length) return null;
            return (
              <div key={group.key}>
                <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{t(`admin.navGroups.${group.key}`)}</p>
                <div className="grid gap-1">{items.map((item) => link(item))}</div>
              </div>
            );
          })}
        </nav>
        <div className="mt-auto grid grid-cols-1 gap-3 pt-6">
          <div className="flex items-center gap-3 rounded-2xl bg-canvas p-3">
            <Avatar name={session.name || session.email} size={38} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{session.name || session.email}</p>
              <p className="truncate text-xs text-muted">{session.email}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={signingOut}
            onClick={signOut}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-2 transition hover:bg-danger-100 hover:text-danger disabled:opacity-60"
          >
            <Icon name="logout" size={19} />
            {t('auth.signOut')}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line/70 bg-surface/85 backdrop-blur-xl">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-8">
            <Link href={`/${lang}/admin`} className="flex items-center gap-2 font-display font-bold text-ink lg:hidden">
              <BrandMark size={34} />
            </Link>
            <p className="hidden text-sm text-muted lg:block">{t('admin.signedInAs', { email: session.email })}</p>
            <div className="ml-auto flex items-center gap-2">
              <div className="hidden md:block">
                <LanguageSwitcher current={lang} path={`/admin${path}`} label={t('language.label')} />
              </div>
              <div className="md:hidden">
                <LanguageSwitcher current={lang} path={`/admin${path}`} label={t('language.label')} variant="menu" />
              </div>
              <button
                type="button"
                disabled={signingOut}
                onClick={signOut}
                aria-label={t('auth.signOut')}
                className="grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-ink-2 transition hover:border-danger hover:text-danger lg:hidden"
              >
                <Icon name="logout" size={18} />
              </button>
            </div>
          </div>
          <nav aria-label={t('admin.dashboard')} className="flex gap-1.5 overflow-x-auto px-4 pb-3 lg:hidden">
            {GROUPS.flatMap((g) => g.items.filter(visible)).map((item) => link(item, true))}
          </nav>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="animate-rise font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
              {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
            </div>
            {actions}
          </div>
          <div className="mt-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
