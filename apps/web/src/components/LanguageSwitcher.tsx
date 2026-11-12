import Link from 'next/link';
import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@freight/shared';

/** Links to the same page in each language. `path` is the route after the language segment. */
export function LanguageSwitcher({
  current,
  path = '',
  label,
  tone = 'default',
}: {
  current: Language;
  path?: string;
  label: string;
  tone?: 'default' | 'onNavy';
}) {
  const idle = tone === 'onNavy' ? 'text-white/70 hover:text-white' : 'text-muted hover:text-foreground';
  const active = tone === 'onNavy' ? 'text-white' : 'text-foreground';
  return (
    <nav aria-label={label} className="flex gap-3 text-sm">
      {LANGUAGES.map((code) => (
        <Link
          key={code}
          href={`/${code}${path}`}
          lang={code}
          aria-current={code === current ? 'page' : undefined}
          className={code === current ? `font-semibold underline decoration-coral decoration-2 underline-offset-4 ${active}` : idle}
        >
          {LANGUAGE_NAMES[code]}
        </Link>
      ))}
    </nav>
  );
}
