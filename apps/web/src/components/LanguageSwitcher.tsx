'use client';

import Link from 'next/link';
import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@freight/shared';

import { Icon } from './icons';
import { MenuButton } from './MenuButton';

/**
 * One compact language selector for every header: a globe button with the current code (EN/OM/AM)
 * that opens a small menu of the three languages (see MenuButton for the keyboard rules). `path` is
 * the route after the language segment. `inline` (footer only) lists the three names as links.
 */
export function LanguageSwitcher({
  current,
  path = '',
  label,
  tone = 'default',
  variant = 'menu',
}: {
  current: Language;
  path?: string;
  label: string;
  tone?: 'default' | 'onBlue' | 'ghost';
  variant?: 'menu' | 'inline' | 'chips';
}) {
  if (variant === 'chips') {
    // Three equal segments (phone menus and drawers).
    return (
      <nav aria-label={label} className="grid grid-cols-3 gap-1.5 rounded-2xl bg-brand-50 p-1.5">
        {LANGUAGES.map((code) => (
          <Link
            key={code}
            href={`/${code}${path}`}
            lang={code}
            aria-current={code === current ? 'page' : undefined}
            className={`rounded-xl px-2 py-2.5 text-center text-sm font-semibold transition ${
              code === current ? 'bg-surface text-brand-600 shadow-soft' : 'text-ink-2 hover:text-brand-600'
            }`}
          >
            {LANGUAGE_NAMES[code]}
          </Link>
        ))}
      </nav>
    );
  }

  if (variant === 'inline') {
    return (
      <nav aria-label={label} className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
        {LANGUAGES.map((code) => (
          <Link
            key={code}
            href={`/${code}${path}`}
            lang={code}
            aria-current={code === current ? 'page' : undefined}
            className={code === current ? 'font-semibold text-ink underline decoration-brand-500 decoration-2 underline-offset-4' : 'text-muted hover:text-ink'}
          >
            {LANGUAGE_NAMES[code]}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <MenuButton
      label={`${label}: ${LANGUAGE_NAMES[current]}`}
      tone={tone}
      button={
        <>
          <Icon name="globe" size={18} />
          <span className="uppercase">{current}</span>
        </>
      }
      items={LANGUAGES.map((code) => ({
        key: code,
        label: LANGUAGE_NAMES[code],
        hint: code,
        lang: code,
        href: `/${code}${path}`,
        checked: code === current,
      }))}
    />
  );
}
