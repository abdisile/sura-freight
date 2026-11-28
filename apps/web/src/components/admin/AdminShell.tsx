'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { adminPathFor, recheckAdminSession, useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';

/** Staff areas. Those without a path arrive in later milestones. */
const NAV: { key: string; path?: string }[] = [
  { key: 'dashboard', path: '' },
  { key: 'drivers', path: '/drivers' },
  { key: 'shipments', path: '/shipments' },
  { key: 'jobs', path: '/shipments?status=bidding_open' },
  { key: 'payments', path: '/payments' },
  { key: 'payouts', path: '/payouts' },
  { key: 'activity', path: '/activity' },
  { key: 'settings' },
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
  children,
}: {
  active: string;
  title: string;
  subtitle?: string;
  /** Path after /<lang>/admin, used by the language switcher. */
  path: string;
  children: ReactNode;
}) {
  const { lang, t } = useT();
  const router = useRouter();
  const session = useAdminSession();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (session.status !== 'loading' && session.status !== 'ready') {
      router.replace(`/${lang}/admin${adminPathFor(session) ?? ''}`);
    }
  }, [session, lang, router]);

  if (session.status !== 'ready') {
    return <main className="theme-night min-h-screen flex-1" aria-busy="true" />;
  }

  return (
    <div className="theme-night flex min-h-screen flex-1 flex-col md:flex-row">
      <aside className="border-b border-white/10 bg-black/20 md:w-64 md:shrink-0 md:border-b-0 md:border-r">
        <Link href={`/${lang}/admin`} className="flex items-center gap-2.5 px-5 py-5 font-display text-lg font-bold">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-coral text-navy">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
            </svg>
          </span>
          {t('app.name')}
        </Link>
        <nav aria-label={t('admin.dashboard')} className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:pb-0">
          {NAV.map((item) =>
            item.path !== undefined ? (
              <Link
                key={item.key}
                href={`/${lang}/admin${item.path}`}
                aria-current={item.key === active ? 'page' : undefined}
                className={`whitespace-nowrap rounded-xl px-3 py-2 text-sm hover:bg-white/10 ${item.key === active ? 'bg-white/10 font-semibold' : ''}`}
              >
                {t(`admin.nav.${item.key}`)}
              </Link>
            ) : (
              <span key={item.key} aria-disabled="true" className="whitespace-nowrap rounded-xl px-3 py-2 text-sm text-muted/60">
                {t(`admin.nav.${item.key}`)}
              </span>
            ),
          )}
        </nav>
      </aside>

      <main className="min-w-0 flex-1 px-5 py-6 sm:px-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-4">
            <LanguageSwitcher current={lang} path={`/admin${path}`} label={t('language.label')} tone="onNavy" />
            <button
              type="button"
              disabled={signingOut}
              onClick={async () => {
                setSigningOut(true);
                await createClient().auth.signOut({ scope: 'local' });
                recheckAdminSession();
                setSigningOut(false);
                router.replace(`/${lang}/admin/sign-in`);
              }}
              className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10"
            >
              {t('auth.signOut')}
            </button>
          </div>
        </header>
        <div className="mt-8">{children}</div>
      </main>
    </div>
  );
}
