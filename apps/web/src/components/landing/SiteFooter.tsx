import Link from 'next/link';
import type { ReactNode } from 'react';

import { BrandMark } from '@/components/icons';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';

import { HomeLink } from './HomeLink';
import { Container, type SectionProps } from './ui';

/** The landing footer: the brand and its promise, three link columns, the languages, the small print. */
export function SiteFooter({ t, lang }: SectionProps) {
  return (
    <footer className="border-t border-line bg-wash">
      <Container className="grid grid-cols-2 gap-x-6 gap-y-10 py-14 sm:grid-cols-4 lg:grid-cols-12 lg:py-16">
        <div className="col-span-2 sm:col-span-4 lg:col-span-5">
          <HomeLink className="inline-flex items-center gap-2.5 rounded-lg">
            <BrandMark size={34} />
            <span className="font-display text-lg font-bold tracking-tight text-ink">{t('app.name')}</span>
          </HomeLink>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">{t('app.tagline')}</p>
          <div className="mt-6">
            <LanguageSwitcher current={lang} label={t('language.label')} variant="inline" />
          </div>
        </div>
        <Column first title={t('landing.footer.service')}>
          <FooterLink href="#app">{t('landing.nav.app')}</FooterLink>
          <FooterLink href="#features">{t('landing.nav.features')}</FooterLink>
          <FooterLink href="#how">{t('landing.nav.how')}</FooterLink>
          <FooterLink href="#faq">{t('landing.nav.faq')}</FooterLink>
        </Column>
        <Column title={t('landing.footer.forYou')}>
          <FooterLink href="#customers">{t('landing.nav.customers')}</FooterLink>
          <FooterLink href="#drivers">{t('landing.nav.drivers')}</FooterLink>
        </Column>
        <Column title={t('landing.footer.account')}>
          <FooterLink href={`/${lang}/sign-in`}>{t('auth.signIn')}</FooterLink>
          <FooterLink href={`/${lang}/sign-up`}>{t('auth.createAccount')}</FooterLink>
          <FooterLink href={`/${lang}/staff/sign-in`} small>
            {t('landing.footer.staff')}
          </FooterLink>
        </Column>
        <div className="col-span-2 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-xs text-muted sm:col-span-4 lg:col-span-12">
          <p>{t('landing.footer.rights')}</p>
          <p>{t('welcome.devNotice')}</p>
        </div>
      </Container>
    </footer>
  );
}

function Column({ title, first = false, children }: { title: string; first?: boolean; children: ReactNode }) {
  return (
    <div className={`lg:col-span-2 ${first ? 'lg:col-start-7' : ''}`}>
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      <div className="mt-4 grid gap-3">{children}</div>
    </div>
  );
}

function FooterLink({ href, children, small = false }: { href: string; children: ReactNode; small?: boolean }) {
  return (
    <Link href={href} className={`link-underline w-fit text-muted transition-colors hover:text-ink ${small ? 'text-xs' : 'text-sm'}`}>
      {children}
    </Link>
  );
}
