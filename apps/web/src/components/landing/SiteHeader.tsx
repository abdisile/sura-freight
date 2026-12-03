'use client';

import Link from 'next/link';
import { useId, useSyncExternalStore } from 'react';

import { BrandMark, Icon } from '@/components/icons';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeChoice, ThemeMenu } from '@/components/ThemeMenu';
import { useModalDialog } from '@/components/useModalDialog';
import { useT } from '@/lib/i18n-client';

import { AccountLink } from './AccountLink';
import { HomeLink } from './HomeLink';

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
 * The landing page's floating navigation bar, inset from the edges, its corners matched to the
 * buttons (button radius 10px + the 6–8px gap around them = 16px / 18px, so both read as the same
 * roundness; change them together): solid white with a hairline border and a soft shadow in the
 * light theme, solid charcoal in the dark theme (landing.css, .nav-bar), so it reads the same over
 * every section. A thin solid bar along its
 * bottom edge shows how far down the page you are (CSS scroll-driven animation where the browser has
 * it; nothing otherwise). The logo goes back to the top. On phones and tablets the links, theme and
 * language move into a menu sheet (a modal dialog: focus stays inside, Escape closes).
 */
export function SiteHeader() {
  const { lang, t } = useT();
  const scrolled = useSyncExternalStore(subscribe, () => window.scrollY > 24, () => false);
  const { dialog, trigger, open, show, close, onKeyDown, onClick } = useModalDialog();
  const titleId = useId();
  const signUp = (role: 'customer' | 'driver') => `/${lang}/sign-up?role=${role}`;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4">
      <div data-scrolled={scrolled} className="nav-bar pointer-events-auto relative mx-auto flex max-w-[1180px] items-center gap-2 rounded-[16px] py-1.5 pl-2 pr-1.5 sm:rounded-[18px] sm:py-2 sm:pl-3 sm:pr-2">
        <span aria-hidden className="nav-progress" />
        <HomeLink className="nav-home flex shrink-0 items-center gap-2.5 rounded-full py-0.5 pr-2">
          <BrandMark size={34} />
          <span className="hidden whitespace-nowrap font-display text-[17px] font-bold tracking-tight text-ink min-[380px]:inline">{t('app.name')}</span>
        </HomeLink>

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
            className="grid h-10 w-10 place-items-center rounded-full text-ink-2 transition-colors hover:bg-hover hover:text-ink lg:hidden"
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
              className="grid h-10 w-10 place-items-center rounded-full border border-line text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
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
                className="flex items-center justify-between rounded-xl px-4 py-3 font-display text-base font-semibold text-ink transition-colors hover:bg-hover"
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
