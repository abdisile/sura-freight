import { LANGUAGE_NAMES, LANGUAGES } from '@freight/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { BrandMark, Icon, type IconName } from '@/components/icons';
import { AccountLink } from '@/components/landing/AccountLink';
import { RouteLine, StepTrack } from '@/components/landing/Motion';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Reveal } from '@/components/Reveal';
import { StickyHeader } from '@/components/StickyHeader';
import { ThemeMenu } from '@/components/ThemeMenu';
import { getLanguage, getT } from '@/lib/i18n';

type T = Awaited<ReturnType<typeof getT>>;

// Real screenshots from the app, with fake example data (public/marketing).
const SCREENS: { key: 'home' | 'booking' | 'tracking' | 'jobs'; src: string }[] = [
  { key: 'home', src: '/marketing/app-home.png' },
  { key: 'booking', src: '/marketing/app-booking.png' },
  { key: 'tracking', src: '/marketing/app-tracking.png' },
  { key: 'jobs', src: '/marketing/app-jobs.png' },
];
const STEPS: [string, IconName][] = [
  ['s1', 'pin'],
  ['s2', 'users'],
  ['s3', 'card'],
  ['s4', 'route'],
];
const FAQ = ['pay', 'price', 'address', 'phone', 'goods', 'tracking', 'drivers', 'languages'] as const;

/**
 * The public landing page: what the service does, for whom, and how, without invented numbers,
 * reviews or partner logos. Signed-in visitors stay here too (the header offers their dashboard).
 * Layout: a 12-column grid inside a 1200 px container; one type scale (t-display, t-h2, t-lead).
 */
export default async function LandingPage() {
  const [lang, t] = await Promise.all([getLanguage(), getT()]);
  const signUp = (role: 'customer' | 'driver') => `/${lang}/sign-up?role=${role}`;

  return (
    <div className="flex flex-1 flex-col overflow-x-clip bg-canvas">
      <StickyHeader>
        <div className="mx-auto flex w-full max-w-[1200px] items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <Link href={`/${lang}`} className="flex items-center gap-2.5">
            {/* White tile over the blue hero, the blue tile once the header turns white. */}
            <span className="flex group-data-[scrolled=true]:hidden">
              <BrandMark size={38} variant="onBlue" />
            </span>
            <span className="hidden group-data-[scrolled=true]:flex">
              <BrandMark size={38} />
            </span>
            <span className="hidden whitespace-nowrap font-display text-lg font-bold tracking-tight sm:inline">{t('app.name')}</span>
          </Link>
          <nav aria-label={t('landing.footer.service')} className="hidden items-center gap-1 text-sm font-semibold lg:flex">
            {(
              [
                ['#how', 'landing.nav.how'],
                ['#features', 'landing.nav.features'],
                ['#drivers', 'landing.nav.drivers'],
                ['#faq', 'landing.nav.faq'],
              ] as const
            ).map(([href, key]) => (
              <a key={href} href={href} className="rounded-full px-4 py-2 opacity-85 transition hover:bg-current/10 hover:opacity-100">
                {t(key)}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <ThemeMenu />
            <LanguageSwitcher current={lang} label={t('language.label')} />
            <AccountLink />
          </div>
        </div>
      </StickyHeader>

      <main>
        {/* ── Hero: one headline, two calls to action ────────────────────── */}
        <section className="bg-hero hero-circles relative overflow-hidden rounded-b-[2.5rem] pb-44 pt-32 sm:pb-60 sm:pt-40">
          <div className="hero-dots pointer-events-none absolute inset-0 opacity-25" aria-hidden />
          <div className="pointer-events-none absolute -bottom-40 left-1/2 h-[28rem] w-[56rem] -translate-x-1/2 rounded-full bg-aqua-400/25 blur-3xl" aria-hidden />
          <Container className="relative text-center">
            <div className="col-span-12 lg:col-span-10 lg:col-start-2">
              <p className="animate-rise inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-sm font-semibold text-white ring-1 ring-white/20">
                <span className="h-2 w-2 rounded-full bg-sun" aria-hidden />
                {t('landing.hero.badge')}
              </p>
              <h1 className="t-display animate-rise mx-auto mt-6 max-w-4xl text-white [animation-delay:80ms]">
                {t('landing.hero.title1')} <span className="accent-word text-[1.06em] text-[#fde68a]">{t('landing.hero.title2')}</span>
              </h1>
              <p className="t-lead animate-rise mx-auto mt-6 max-w-2xl text-white/85 [animation-delay:160ms]">{t('landing.hero.subtitle')}</p>
              <div className="animate-rise mt-9 flex flex-wrap items-center justify-center gap-3 [animation-delay:240ms]">
                <Link href={signUp('customer')} className="btn btn-sun">
                  {t('landing.hero.ctaPrimary')}
                  <Icon name="arrowRight" size={18} className="btn-arrow" />
                </Link>
                <Link href={signUp('driver')} className="btn btn-glass">
                  <Icon name="truck" size={18} />
                  {t('landing.hero.ctaSecondary')}
                </Link>
              </div>
              <p className="animate-rise mt-5 flex items-center justify-center gap-2 text-sm text-white/75 [animation-delay:300ms]">
                <Icon name="shield" size={16} />
                {t('landing.hero.note')}
              </p>
            </div>
          </Container>
        </section>

        {/* ── The app: real screenshots in device frames, over the hero's edge ─ */}
        <section aria-label={t('landing.showcase.eyebrow')} className="relative z-10 -mt-32 sm:-mt-44">
          <Container>
            <ul className="col-span-12 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
              {SCREENS.map((s, i) => (
                <Reveal as="li" key={s.key} delay={i * 90} className={i % 2 ? 'lg:mt-12' : ''}>
                  <Device src={s.src} alt={t(`landing.showcase.alt.${s.key}`)} />
                  <h3 className="mt-5 text-center font-display text-base font-semibold text-ink sm:text-lg">{t(`landing.screens.${s.key}.title`)}</h3>
                  <p className="mx-auto mt-1 max-w-[16rem] text-center text-sm leading-relaxed text-muted">{t(`landing.screens.${s.key}.body`)}</p>
                </Reveal>
              ))}
            </ul>
            <p className="col-span-12 mt-8 text-center text-xs text-muted">{t('landing.showcase.note')}</p>
          </Container>
        </section>

        {/* ── Features (bento) ─────────────────────────────────────────────── */}
        <Section id="features" eyebrow={t('landing.features.eyebrow')} title={t('landing.features.title')} lead={t('landing.features.lead')}>
          <div className="col-span-12 grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-12">
            <Bento className="lg:col-span-7 lg:row-span-2" icon="card" title={t('landing.features.price.title')} body={t('landing.features.price.body')}>
              <PriceVisual t={t} />
            </Bento>
            <Bento className="lg:col-span-5" icon="shield" title={t('landing.features.verified.title')} body={t('landing.features.verified.body')} delay={80}>
              <div className="flex flex-wrap gap-2">
                {(['licence', 'vehicle', 'documents'] as const).map((k) => (
                  <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-success-100 px-3 py-1.5 text-sm font-semibold text-success-ink">
                    <Icon name="check" size={14} strokeWidth={3} />
                    {t(`landing.features.verified.${k}`)}
                  </span>
                ))}
              </div>
            </Bento>
            <Bento className="lg:col-span-5" icon="wallet" title={t('landing.features.pay.title')} body={t('landing.features.pay.body')} delay={120}>
              <div className="flex flex-wrap gap-2">
                {(['bank', 'mobile'] as const).map((k) => (
                  <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-700">
                    <Icon name={k === 'bank' ? 'card' : 'phone'} size={14} />
                    {t(`landing.features.pay.${k}`)}
                  </span>
                ))}
              </div>
            </Bento>
            <Bento className="lg:col-span-4" icon="route" title={t('landing.features.track.title')} body={t('landing.features.track.body')} delay={80} />
            <Bento className="lg:col-span-4" icon="lock" title={t('landing.features.privacy.title')} body={t('landing.features.privacy.body')} delay={140} />
            <Bento className="md:col-span-2 lg:col-span-4" icon="globe" title={t('landing.features.languages.title')} body={t('landing.features.languages.body')} delay={200}>
              <div className="flex flex-wrap gap-2">
                {LANGUAGES.map((code) => (
                  <span key={code} lang={code} className="rounded-full bg-aqua-50 px-3 py-1.5 text-sm font-semibold text-aqua-700">
                    {LANGUAGE_NAMES[code]}
                  </span>
                ))}
              </div>
            </Bento>
          </div>
        </Section>

        {/* ── How it works: the route drawn by scroll, then four steps ────── */}
        <Section id="how" eyebrow={t('landing.how.title')} title={t('landing.how.heading')} lead={t('landing.how.subtitle')}>
          <div className="col-span-12">
            <RouteLine labels={[t('landing.route.from'), t('landing.route.to')]} />
          </div>
          <div className="col-span-12 mt-4">
            <StepTrack count={STEPS.length}>
              <ol className="relative grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-4">
                {STEPS.map(([s, icon], i) => (
                  <Reveal as="li" key={s} delay={i * 110} className="card relative p-6">
                    <div className="flex items-center justify-between">
                      <span data-step={i + 0.5} className="step-dot grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                        <Icon name={icon} size={24} />
                      </span>
                      <span className="num text-3xl font-bold text-brand-100">{`0${i + 1}`}</span>
                    </div>
                    <h3 className="mt-5 font-display text-lg font-semibold text-ink">{t(`landing.how.${s}.title`)}</h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`landing.how.${s}.body`)}</p>
                  </Reveal>
                ))}
              </ol>
            </StepTrack>
          </div>
        </Section>

        {/* ── Customers and drivers, side by side ─────────────────────────── */}
        <Section eyebrow={t('landing.audience.eyebrow')} title={t('landing.audience.title')}>
          <Reveal as="article" className="card col-span-12 p-7 sm:p-9 lg:col-span-6">
            <span id="customers" className="block scroll-mt-28" />
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
              <Icon name="package" size={24} />
            </span>
            <h3 className="mt-5 font-display text-2xl font-bold text-ink">{t('landing.customers.title')}</h3>
            <p className="mt-2 text-muted">{t('landing.customers.body')}</p>
            <PointList items={['p1', 'p2', 'p3', 'p4'].map((p) => t(`landing.customers.${p}`))} />
            <Link href={signUp('customer')} className="btn btn-primary mt-8">
              {t('landing.hero.ctaPrimary')}
              <Icon name="arrowRight" size={18} className="btn-arrow" />
            </Link>
          </Reveal>
          <Reveal as="article" delay={100} className="bg-hero hero-circles relative col-span-12 overflow-hidden rounded-2xl p-7 shadow-lift sm:p-9 lg:col-span-6">
            <span id="drivers" className="block scroll-mt-28" />
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-[#1640b8]">
              <Icon name="truck" size={24} />
            </span>
            <h3 className="mt-5 font-display text-2xl font-bold text-white">{t('landing.drivers.title')}</h3>
            <p className="mt-2 text-white/85">{t('landing.drivers.body')}</p>
            <PointList onBlue items={['p1', 'p2', 'p3', 'p4'].map((p) => t(`landing.drivers.${p}`))} />
            <Link href={signUp('driver')} className="btn btn-sun mt-8">
              {t('landing.drivers.cta')}
              <Icon name="arrowRight" size={18} className="btn-arrow" />
            </Link>
          </Reveal>
        </Section>

        {/* ── Trust and safety ────────────────────────────────────────────── */}
        <Section id="trust" eyebrow={t('landing.trust.eyebrow')} title={t('landing.trust.title')} lead={t('landing.trust.lead')}>
          <ul className="col-span-12 grid gap-4 sm:gap-5 md:grid-cols-3">
            {(
              [
                ['verified', 'shield'],
                ['payments', 'checkCircle'],
                ['privacy', 'lock'],
              ] as [string, IconName][]
            ).map(([k, icon], i) => (
              <Reveal as="li" key={k} delay={i * 90} className="card card-hover p-6 sm:p-7">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                  <Icon name={icon} size={22} />
                </span>
                <h3 className="mt-5 font-display text-lg font-semibold text-ink">{t(`landing.trust.${k}.title`)}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`landing.trust.${k}.body`)}</p>
              </Reveal>
            ))}
          </ul>
        </Section>

        {/* ── Questions and answers ───────────────────────────────────────── */}
        <Section id="faq" eyebrow={t('landing.faq.eyebrow')} title={t('landing.faq.title')} lead={t('landing.faq.lead')} split>
          <div className="col-span-12 grid gap-3 lg:col-span-7 lg:col-start-6">
            {FAQ.map((k) => (
              <details key={k} className="faq group card overflow-hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold text-ink transition hover:text-brand-600 sm:px-6 [&::-webkit-details-marker]:hidden">
                  {t(`landing.faq.items.${k}.q`)}
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600 transition-transform duration-300 group-open:rotate-45">
                    <Icon name="plus" size={16} strokeWidth={2.5} />
                  </span>
                </summary>
                <p className="px-5 pb-5 text-[15px] leading-relaxed text-muted sm:px-6">{t(`landing.faq.items.${k}.a`)}</p>
              </details>
            ))}
          </div>
        </Section>

        {/* ── Final call to action ────────────────────────────────────────── */}
        <section className="pb-20 sm:pb-28">
          <Container>
            <Reveal className="bg-hero hero-circles relative col-span-12 overflow-hidden rounded-[2rem] px-7 py-14 text-center shadow-lift sm:px-12 sm:py-20">
              <div className="hero-dots pointer-events-none absolute inset-0 opacity-25" aria-hidden />
              <div className="relative mx-auto max-w-2xl">
                <h2 className="t-h2 text-white">{t('landing.final.title')}</h2>
                <p className="t-lead mt-4 text-white/85">{t('landing.final.body')}</p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                  <Link href={signUp('customer')} className="btn btn-sun">
                    {t('landing.hero.ctaPrimary')}
                    <Icon name="arrowRight" size={18} className="btn-arrow" />
                  </Link>
                  <Link href={signUp('driver')} className="btn btn-glass">
                    {t('landing.hero.ctaSecondary')}
                  </Link>
                </div>
              </div>
            </Reveal>
          </Container>
        </section>
      </main>

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer className="border-t border-line bg-surface">
        <Container className="gap-y-10 py-14">
          <div className="col-span-12 lg:col-span-4">
            <Link href={`/${lang}`} className="inline-flex items-center gap-2.5">
              <BrandMark size={36} />
              <span className="font-display text-lg font-bold tracking-tight text-ink">{t('app.name')}</span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">{t('app.tagline')}</p>
          </div>
          <FooterColumn title={t('landing.footer.service')}>
            <FooterLink href="#how">{t('landing.nav.how')}</FooterLink>
            <FooterLink href="#features">{t('landing.nav.features')}</FooterLink>
            <FooterLink href="#faq">{t('landing.nav.faq')}</FooterLink>
          </FooterColumn>
          <FooterColumn title={t('landing.footer.forYou')}>
            <FooterLink href="#customers">{t('landing.nav.customers')}</FooterLink>
            <FooterLink href="#drivers">{t('landing.nav.drivers')}</FooterLink>
          </FooterColumn>
          <FooterColumn title={t('landing.footer.account')}>
            <FooterLink href={`/${lang}/sign-in`}>{t('auth.signIn')}</FooterLink>
            <FooterLink href={`/${lang}/sign-up`}>{t('auth.createAccount')}</FooterLink>
            <FooterLink href={`/${lang}/staff/sign-in`} small>
              {t('landing.footer.staff')}
            </FooterLink>
          </FooterColumn>
          <FooterColumn title={t('landing.footer.language')}>
            <LanguageSwitcher current={lang} label={t('language.label')} variant="inline" />
          </FooterColumn>
          <div className="col-span-12 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-xs text-muted">
            <p>{t('landing.footer.rights')}</p>
            <p>{t('welcome.devNotice')}</p>
          </div>
        </Container>
      </footer>
    </div>
  );
}

/** The 1200 px container with a 12-column grid. */
function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto grid w-full max-w-[1200px] grid-cols-12 gap-x-4 px-5 sm:gap-x-6 sm:px-8 ${className}`}>{children}</div>;
}

/** A section with an eyebrow, a title and an optional lead, on the 12-column grid. */
function Section({
  id,
  eyebrow,
  title,
  lead,
  split = false,
  children,
}: {
  id?: string;
  eyebrow: string;
  title: string;
  lead?: string;
  /** Heading on the left (4 columns), content on the right. */
  split?: boolean;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 py-20 sm:py-28">
      <Container className="gap-y-10 sm:gap-y-12">
        <Reveal className={split ? 'col-span-12 lg:col-span-4' : 'col-span-12 lg:col-span-8'}>
          <p className="t-eyebrow text-brand-600">{eyebrow}</p>
          <h2 className="t-h2 mt-3 text-ink">{title}</h2>
          {lead && <p className="t-lead mt-4 text-muted">{lead}</p>}
        </Reveal>
        {children}
      </Container>
    </section>
  );
}

/** A bento card: icon, title, text and an optional small visual. */
function Bento({ className = '', icon, title, body, delay = 0, children }: { className?: string; icon: IconName; title: string; body: string; delay?: number; children?: ReactNode }) {
  return (
    <Reveal delay={delay} className={`card card-hover flex flex-col gap-5 p-6 sm:p-7 ${className}`}>
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <Icon name={icon} size={22} />
      </span>
      <div>
        <h3 className="font-display text-lg font-semibold text-ink sm:text-xl">{title}</h3>
        <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-muted">{body}</p>
      </div>
      {children && <div className="mt-auto">{children}</div>}
    </Reveal>
  );
}

/** Private bids become one price (no amounts: the point is the shape of the process). */
function PriceVisual({ t }: { t: T }) {
  return (
    <div className="grid items-center gap-4 rounded-2xl border border-line bg-canvas p-5 sm:grid-cols-[1fr_auto_1fr]" aria-hidden>
      <ul className="grid gap-2">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex items-center gap-2.5 rounded-xl border border-dashed border-line px-3 py-2.5 text-sm text-muted" style={{ opacity: 1 - i * 0.22 }}>
            <Icon name="truck" size={16} />
            {t('landing.features.price.bid')}
            <span className="ml-auto h-2 w-10 rounded-full bg-line" />
          </li>
        ))}
      </ul>
      <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-brand-50 text-brand-600 max-sm:rotate-90">
        <Icon name="arrowRight" size={18} />
      </span>
      <div className="rounded-2xl bg-hero p-4 text-white shadow-lift">
        <p className="text-sm text-white/80">{t('landing.features.price.yours')}</p>
        <p className="mt-2 flex items-center gap-2 font-display text-lg font-bold">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-white text-[#1640b8]">
            <Icon name="check" size={14} strokeWidth={3} />
          </span>
          {t('landing.features.price.one')}
        </p>
      </div>
    </div>
  );
}

/** A phone frame around a real screenshot; width and height are set, so nothing shifts as it loads. */
function Device({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="device relative mx-auto w-full max-w-[16.5rem] rounded-[2.4rem] bg-[#0b1220] p-[0.45rem] shadow-[0_34px_60px_-26px_rgb(10_27_77/0.6)] ring-1 ring-black/10 transition duration-500 hover:-translate-y-1.5">
      <span aria-hidden className="absolute left-1/2 top-[0.9rem] z-10 h-[1.05rem] w-[30%] -translate-x-1/2 rounded-full bg-[#0b1220]" />
      {/* eslint-disable-next-line @next/next/no-img-element -- a static screenshot in public/; no optimiser needed */}
      <img src={src} alt={alt} width={780} height={1688} loading="lazy" decoding="async" className="block h-auto w-full rounded-[1.95rem] bg-canvas" />
    </div>
  );
}

function PointList({ items, onBlue }: { items: string[]; onBlue?: boolean }) {
  return (
    <ul className="mt-6 grid gap-3">
      {items.map((p) => (
        <li key={p} className={`flex items-center gap-3 font-medium ${onBlue ? 'text-white' : 'text-ink-2'}`}>
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${onBlue ? 'bg-white/20 text-white' : 'bg-brand-50 text-brand-600'}`}>
            <Icon name="check" size={15} strokeWidth={3} />
          </span>
          {p}
        </li>
      ))}
    </ul>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="col-span-6 sm:col-span-3 lg:col-span-2">
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      <div className="mt-3 grid gap-2.5">{children}</div>
    </div>
  );
}

function FooterLink({ href, children, small = false }: { href: string; children: ReactNode; small?: boolean }) {
  return (
    <Link href={href} className={`w-fit text-muted transition hover:text-ink ${small ? 'text-xs' : 'text-sm'}`}>
      {children}
    </Link>
  );
}
