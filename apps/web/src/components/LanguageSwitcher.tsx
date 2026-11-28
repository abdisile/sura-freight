import Link from 'next/link';
import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@freight/shared';

import { Icon } from './icons';

/**
 * Links to the same page in each language. `path` is the route after the language segment.
 * `inline` shows the three names; `menu` folds them behind a globe button (phone top bars).
 */
export function LanguageSwitcher({
  current,
  path = '',
  label,
  tone = 'default',
  variant = 'inline',
}: {
  current: Language;
  path?: string;
  label: string;
  tone?: 'default' | 'onGreen';
  variant?: 'inline' | 'menu';
}) {
  if (variant === 'menu') {
    return (
      <details className="group relative">
        <summary
          aria-label={label}
          className={`flex h-10 cursor-pointer list-none items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition [&::-webkit-details-marker]:hidden ${
            tone === 'onGreen' ? 'bg-white/15 text-white hover:bg-white/25' : 'border border-line bg-surface text-ink-2 hover:border-brand-500'
          }`}
        >
          <Icon name="globe" size={18} />
          <span className="uppercase">{current}</span>
        </summary>
        <nav aria-label={label} className="card absolute right-0 z-40 mt-2 grid min-w-40 gap-1 p-1.5">
          {LANGUAGES.map((code) => (
            <Link
              key={code}
              href={`/${code}${path}`}
              lang={code}
              aria-current={code === current ? 'page' : undefined}
              className={`rounded-lg px-3 py-2 text-sm ${code === current ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-2 hover:bg-canvas'}`}
            >
              {LANGUAGE_NAMES[code]}
            </Link>
          ))}
        </nav>
      </details>
    );
  }
  const idle = tone === 'onGreen' ? 'text-white/75 hover:text-white' : 'text-muted hover:text-ink';
  const active = tone === 'onGreen' ? 'text-white decoration-sun' : 'text-ink decoration-brand-500';
  return (
    <nav aria-label={label} className="flex gap-3 text-sm">
      {LANGUAGES.map((code) => (
        <Link
          key={code}
          href={`/${code}${path}`}
          lang={code}
          aria-current={code === current ? 'page' : undefined}
          className={code === current ? `font-semibold underline decoration-2 underline-offset-4 ${active}` : idle}
        >
          {LANGUAGE_NAMES[code]}
        </Link>
      ))}
    </nav>
  );
}
