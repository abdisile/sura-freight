'use client';

import Link from 'next/link';
import { useId, useSyncExternalStore } from 'react';

import { BrandMark, Icon } from '@/components/icons';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeChoice, ThemeMenu } from '@/components/ThemeMenu';
import { useModalDialog } from '@/components/useModalDialog';
import { useT } from '@/lib/i18n-client';

import { AccountLink } from './AccountLink';

const LINKS = [
  ['#app', 'landing.nav.app'],
  ['#features', 'landing.nav.features'],
  ['#how', 'landing.nav.how'],
  ['#drivers', 'landing.nav.drivers'],
  ['#faq', 'landing.nav.faq'],
] as const;

function subscribe(onChange: () => void) {
  window.addEventListener('scroll', onChange, { passive: true });
  return () => window.removeEventListener('scroll', onChange);
}

/**
 * The landing page's floating, rounded navigation: a frosted pill inset from the edges. Its fill is
 * opaque enough that every control keeps at least 4.5:1 contrast over the dark hero, the white
 * sections and the screenshots, in both themes (globals.css, .nav-pill). On phones and tablets the
 * links, theme and language move into a menu sheet (a modal dialog: focus stays inside, Escape closes).
 */
export function SiteHeader() {
  const { lang, t } = useT();
  const scrolled = useSyncExternalStore(subscribe, () => window.scrollY > 24, () => false);
  const { dialog, trigger, open, show, close, onKeyDown, onClick } = useModalDialog();
  const titleId = useId();
  const signUp = (role: 'customer' | 'driver') => `/${lang}/sign-up?role=${role}`;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4">
      <div data-scrolled={scrolled} className="nav-pill pointer-events-auto mx-auto flex max-w-[1180px] items-center gap-2 rounded-full py-1.5 pl-1.5 pr-1.5 sm:py-2 sm:pl-2 sm:pr-2">
        <Link href={`/${lang}`} className="flex shrink-0 items-center gap-2.5 rounded-full py-0.5 pl-0.5 pr-2">
          <BrandMark size={36} />
          <span className="hidden whitespace-nowrap font-display text-[17px] font-bold tracking-tight text-ink min-[380px]:inline">{t('app.name')}</span>
        </Link>

        <nav aria-label={t('landing.footer.service')} className="mx-auto hidden items-center gap-0.5 lg:flex">
          {LINKS.map(([href, key]) => (
            <a key={href} href={href} className="nav-link">
              {t(key)}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1 lg:ml-0">
          <span className="hidden items-center gap-0.5 lg:flex">
            <ThemeMenu tone="ghost" />
            <LanguageSwitcher current={lang} label={t('language.label')} tone="ghost" />
          </span>
          <AccountLink className="max-sm:px-3.5" />
          <button
            ref={trigger}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={t('landing.nav.menu')}
            onClick={show}
            className="grid h-10 w-10 place-items-center rounded-full text-ink-2 transition hover:bg-ink/7 hover:text-ink active:scale-95 lg:hidden"
          >
            <Icon name="menu" size={20} />
          </button>
        </div>
      </div>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        onClick={onClick}
        className="nav-sheet lock-scroll pointer-events-auto"
      >
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2.5">
              <BrandMark size={34} />
              <span id={titleId} className="font-display text-lg font-bold text-ink">
                {t('app.name')}
              </span>
            </span>
            <button
              type="button"
              onClick={close}
              aria-label={t('landing.nav.close')}
              className="grid h-10 w-10 place-items-center rounded-full border border-line text-ink-2 transition hover:border-brand-500 hover:text-brand-600"
            >
              <Icon name="x" size={18} />
            </button>
          </div>

          <nav aria-label={t('landing.footer.service')} className="mt-4 grid gap-1">
            {LINKS.map(([href, key]) => (
              <a
                key={href}
                href={href}
                onClick={close}
                className="flex items-center justify-between rounded-2xl px-4 py-3.5 font-display text-lg font-semibold text-ink transition hover:bg-brand-50"
              >
                {t(key)}
                <Icon name="chevronRight" size={18} className="text-muted" />
              </a>
            ))}
          </nav>

          <div className="mt-4 grid gap-4 border-t border-line pt-4">
            <div className="grid gap-2">
              <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">{t('web.theme.label')}</p>
              <ThemeChoice />
            </div>
            <div className="grid gap-2">
              <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">{t('language.label')}</p>
              <LanguageSwitcher current={lang} label={t('language.label')} variant="chips" />
            </div>
          </div>

          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            <Link href={signUp('customer')} onClick={close} className="btn btn-sun">
              {t('landing.hero.ctaPrimary')}
              <Icon name="arrowRight" size={18} className="btn-arrow" />
            </Link>
            <Link href={signUp('driver')} onClick={close} className="btn btn-outline">
              <Icon name="truck" size={18} />
              {t('landing.hero.ctaSecondary')}
            </Link>
            <AccountLink onClick={close} className="py-3 text-base sm:col-span-2" />
          </div>
        </div>
      </dialog>
    </header>
  );
}
