import Link from 'next/link';
import { getLanguage, getT } from '@/lib/i18n';
import { LanguageSwitcher } from './LanguageSwitcher';

/** Temporary screen used until the real screen is built in its milestone. */
export async function PlaceholderScreen({ titleKey, path }: { titleKey: string; path: string }) {
  const [lang, t] = await Promise.all([getLanguage(), getT()]);
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <Link href={`/${lang}`} className="font-semibold text-foreground">
          {t('app.name')}
        </Link>
        <LanguageSwitcher current={lang} path={path} label={t('language.label')} />
      </header>
      <h1 className="mb-2 text-2xl font-semibold">{t(titleKey)}</h1>
      <p className="text-muted">{t('placeholder.comingSoon')}</p>
    </main>
  );
}
