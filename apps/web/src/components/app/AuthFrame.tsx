'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useT } from '@/lib/i18n-client';

/** Centered card used by the customer/driver sign-in, sign-up and password pages. */
export function AuthFrame({ title, subtitle, path, children, footer }: { title: string; subtitle?: string; path: string; children: ReactNode; footer?: ReactNode }) {
  const { lang, t } = useT();
  return (
    <main className="flex min-h-screen flex-1 flex-col px-4 py-6 sm:px-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link href={`/${lang}`} className="flex items-center gap-2.5 font-display text-lg font-bold">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-coral text-navy">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
            </svg>
          </span>
          {t('app.name')}
        </Link>
        <LanguageSwitcher current={lang} path={path} label={t('language.label')} />
      </header>
      <section className="mx-auto mt-10 w-full max-w-md rounded-3xl border border-line bg-foreground/[0.03] p-6 sm:mt-16 sm:p-9">
        <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
        <div className="mt-7 grid gap-5">{children}</div>
      </section>
      {footer && <div className="mx-auto mt-6 text-center text-sm">{footer}</div>}
    </main>
  );
}
