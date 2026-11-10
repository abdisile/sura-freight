import Link from 'next/link';
import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@freight/shared';

/** Links to the same area in each language. `path` is the route after the language segment. */
export function LanguageSwitcher({ current, path = '', label }: { current: Language; path?: string; label: string }) {
  return (
    <nav aria-label={label} className="flex gap-3 text-sm">
      {LANGUAGES.map((code) => (
        <Link
          key={code}
          href={`/${code}${path}`}
          lang={code}
          aria-current={code === current ? 'page' : undefined}
          className={code === current ? 'font-semibold underline' : 'text-muted hover:underline'}
        >
          {LANGUAGE_NAMES[code]}
        </Link>
      ))}
    </nav>
  );
}
