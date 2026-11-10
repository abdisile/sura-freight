import Link from 'next/link';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { getLanguage, getT } from '@/lib/i18n';

export default async function WelcomePage() {
  const [lang, t] = await Promise.all([getLanguage(), getT()]);
  const linkClass = 'rounded-md border border-current px-4 py-2 hover:bg-brand hover:text-background';

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <header className="mb-12 flex flex-wrap items-center justify-between gap-4">
        <span className="font-semibold text-brand">{t('app.name')}</span>
        <LanguageSwitcher current={lang} label={t('language.label')} />
      </header>

      <h1 className="mb-3 text-3xl font-semibold">{t('app.tagline')}</h1>
      <p className="mb-8 text-muted">{t('welcome.subtitle')}</p>

      <div className="mb-10 flex flex-wrap gap-3">
        <Link href={`/${lang}/sign-in`} className={linkClass}>{t('auth.signIn')}</Link>
        <Link href={`/${lang}/sign-up`} className={linkClass}>{t('auth.signUp')}</Link>
      </div>

      {/* Development navigation to the placeholder areas; replaced by role-based redirects in M3. */}
      <ul className="flex flex-wrap gap-4 text-sm text-muted">
        <li><Link href={`/${lang}/customer`} className="hover:underline">{t('role.customer')}</Link></li>
        <li><Link href={`/${lang}/driver`} className="hover:underline">{t('role.driver')}</Link></li>
        <li><Link href={`/${lang}/admin`} className="hover:underline">{t('role.admin')}</Link></li>
      </ul>

      <p className="mt-12 text-xs text-muted">{t('welcome.devNotice')}</p>
    </main>
  );
}
