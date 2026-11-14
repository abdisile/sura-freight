'use client';

import Link from 'next/link';
import { useSyncExternalStore, type ReactNode } from 'react';

import { useT } from '@/lib/i18n-client';
import { LanguageSwitcher } from '../LanguageSwitcher';

/** Centered card on navy used by the staff sign-in and two-step pages. */
export function AdminAuthShell({ title, subtitle, path, children }: { title: string; subtitle?: string; path: string; children: ReactNode }) {
  const { lang, t } = useT();
  return (
    <main className="theme-night flex min-h-screen flex-1 flex-col px-4 py-6 sm:px-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link href={`/${lang}`} className="flex items-center gap-2.5 font-display text-lg font-bold">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-coral text-navy">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
            </svg>
          </span>
          {t('app.name')}
        </Link>
        <LanguageSwitcher current={lang} path={`/admin${path}`} label={t('language.label')} tone="onNavy" />
      </header>
      <section className="mx-auto mt-16 w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-7 sm:p-9">
        <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
        <div className="mt-7 space-y-5">{children}</div>
      </section>
    </main>
  );
}

export function Field({
  label,
  ...input
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      <input
        {...input}
        className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3 text-base outline-none transition-colors focus:border-coral"
      />
    </label>
  );
}

export function Notice({ tone, children }: { tone: 'error' | 'info'; children: ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-xl border px-4 py-3 text-sm ${tone === 'error' ? 'border-coral/50 bg-coral/10' : 'border-white/15 bg-white/[0.06]'}`}
    >
      {children}
    </p>
  );
}

const noSubscribe = () => () => {};

/** True once React has taken over the page in the browser (false during server render). */
export function useHydrated() {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

/**
 * Disabled until the page's JavaScript has loaded: a click before that would make the browser
 * submit the form itself. The forms also use method="post", so even then no password ever ends up
 * in the address bar or server logs.
 */
export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  const hydrated = useHydrated();
  return (
    <button type="submit" disabled={busy || !hydrated} className="btn btn-coral w-full disabled:opacity-60">
      {busy ? '…' : children}
    </button>
  );
}
