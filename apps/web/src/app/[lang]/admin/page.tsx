'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { adminPathFor, recheckAdminSession, useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';

const NAV = ['dashboard', 'drivers', 'shipments', 'jobs', 'payments', 'payouts', 'activity', 'settings'] as const;

// Overview cards. The numbers arrive with the milestone that builds each queue.
const CARDS = [
  { key: 'drivers', milestone: 3 },
  { key: 'shipments', milestone: 4 },
  { key: 'payments', milestone: 5 },
] as const;

/** Staff dashboard. Opens only for an admin with a verified authenticator code (aal2). */
export default function AdminDashboardPage() {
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
        <div className="flex items-center gap-2.5 px-5 py-5 font-display text-lg font-bold">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-coral text-navy">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
            </svg>
          </span>
          {t('app.name')}
        </div>
        <nav aria-label={t('admin.dashboard')} className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:pb-0">
          {NAV.map((item) => (
            <span
              key={item}
              aria-current={item === 'dashboard' ? 'page' : undefined}
              className={`whitespace-nowrap rounded-xl px-3 py-2 text-sm ${item === 'dashboard' ? 'bg-white/10 font-semibold' : 'text-muted'}`}
            >
              {t(`admin.nav.${item}`)}
            </span>
          ))}
        </nav>
      </aside>

      <main className="flex-1 px-5 py-6 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight">{t('admin.welcome', { name: session.name })}</h1>
            <p className="mt-1 text-sm text-muted">{t('admin.signedInAs', { email: session.email })}</p>
          </div>
          <div className="flex items-center gap-4">
            <LanguageSwitcher current={lang} path="/admin" label={t('language.label')} tone="onNavy" />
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

        <section className="mt-8 grid gap-4 sm:grid-cols-3">
          {CARDS.map((card) => (
            <div key={card.key} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <p className="text-sm text-muted">{t(`admin.cards.${card.key}`)}</p>
              <p className="mt-3 font-display text-3xl font-bold">—</p>
              <p className="mt-2 text-xs text-muted">{t('admin.cards.comingIn', { milestone: card.milestone })}</p>
            </div>
          ))}
        </section>

        <p className="mt-10 text-xs text-muted">
          <Link href={`/${lang}`} className="link-underline">
            {t('app.name')}
          </Link>{' '}
          · {t('welcome.devNotice')}
        </p>
      </main>
    </div>
  );
}
