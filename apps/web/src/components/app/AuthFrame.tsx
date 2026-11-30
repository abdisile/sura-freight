'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { BrandMark, Icon, type IconName } from '@/components/icons';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeMenu } from '@/components/ThemeMenu';
import { useT } from '@/lib/i18n-client';

export type AuthPanel = { title: ReactNode; body: ReactNode; points: { icon: IconName; text: ReactNode }[] };

/**
 * Split sign-in layout (docs/DESIGN.md): a curved green brand panel beside a clean form card.
 * On phones the panel shrinks to a green band above the card.
 */
export function SplitAuth({
  panel,
  title,
  subtitle,
  switcherPath,
  children,
  footer,
}: {
  panel: AuthPanel;
  title: string;
  subtitle?: string;
  /** Full path after /[lang] for the language switcher. */
  switcherPath: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { lang, t } = useT();
  return (
    <main className="flex min-h-screen flex-1 flex-col bg-canvas lg:flex-row">
      <aside className="bg-hero hero-circles relative overflow-hidden rounded-b-[2rem] px-6 pb-16 pt-6 lg:flex lg:w-[46%] lg:flex-col lg:rounded-b-none lg:rounded-r-[3rem] lg:px-12 lg:pb-12 lg:pt-10">
        <div className="hero-dots pointer-events-none absolute inset-0 opacity-40" aria-hidden />
        <div className="relative flex items-center justify-between gap-3">
          <Link href={`/${lang}`} className="flex items-center gap-2.5 font-display text-lg font-bold text-white">
            <BrandMark size={38} variant="onBlue" />
            {t('app.name')}
          </Link>
          <div className="flex items-center gap-1.5 lg:hidden">
            <ThemeMenu tone="onBlue" />
            <LanguageSwitcher current={lang} path={switcherPath} label={t('language.label')} tone="onBlue" />
          </div>
        </div>
        <div className="relative mt-6 max-w-md lg:mt-auto">
          <h2 className="animate-rise font-display text-2xl font-bold leading-tight text-white sm:text-3xl lg:text-4xl">{panel.title}</h2>
          <p className="mt-2 text-sm text-white/85 sm:text-base lg:mt-4">{panel.body}</p>
          <ul className="mt-8 hidden gap-3 lg:grid">
            {panel.points.map((p, i) => (
              <li key={i} className="animate-rise flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur" style={{ animationDelay: `${150 + i * 80}ms` }}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-[#1640b8]">
                  <Icon name={p.icon} size={18} />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </div>
        <svg aria-hidden viewBox="0 0 400 300" className="pointer-events-none absolute -bottom-24 -right-16 hidden w-[28rem] text-white/10 lg:block">
          <path d="M20 220c60-80 140-110 220-90s120 10 150-40" fill="none" stroke="currentColor" strokeWidth="18" strokeLinecap="round" />
          <path d="M40 260c70-60 150-80 230-60s100 0 120-30" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeDasharray="2 22" />
        </svg>
      </aside>

      <div className="relative -mt-10 flex flex-1 flex-col px-4 pb-8 sm:px-6 lg:mt-0 lg:justify-center lg:px-12">
        <div className="mx-auto hidden w-full max-w-md justify-end gap-2 lg:flex">
          <ThemeMenu />
          <LanguageSwitcher current={lang} path={switcherPath} label={t('language.label')} />
        </div>
        <section className="card animate-rise mx-auto w-full max-w-md p-6 sm:p-9 lg:mt-8">
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-7 grid gap-5">{children}</div>
        </section>
        {footer && <div className="mx-auto mt-6 w-full max-w-md text-center text-sm text-ink-2">{footer}</div>}
      </div>
    </main>
  );
}

/** Sign-in, sign-up and password pages for customers and drivers. */
export function AuthFrame({ title, subtitle, path, children, footer }: { title: string; subtitle?: string; path: string; children: ReactNode; footer?: ReactNode }) {
  const { t } = useT();
  return (
    <SplitAuth
      panel={{
        title: t('landing.hero.title1'),
        body: t('landing.hero.subtitle'),
        points: [
          { icon: 'shield', text: t('landing.trust.verified.title') },
          { icon: 'card', text: t('landing.trust.payments.title') },
          { icon: 'lock', text: t('landing.trust.privacy.title') },
        ],
      }}
      title={title}
      subtitle={subtitle}
      switcherPath={path}
      footer={footer}
    >
      {children}
    </SplitAuth>
  );
}
