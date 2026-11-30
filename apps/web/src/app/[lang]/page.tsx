import { LANGUAGE_NAMES, LANGUAGES } from '@freight/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { BrandMark, Icon, type IconName } from '@/components/icons';
import { CountOnView, Parallax, Spotlight } from '@/components/landing/Effects';
import { HeroMap } from '@/components/landing/HeroMap';
import { StepTrack } from '@/components/landing/Motion';
import { SiteHeader } from '@/components/landing/SiteHeader';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Reveal } from '@/components/Reveal';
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

// Product facts, not statistics: the goods types customers can book and the vehicle sizes drivers
// register (the database seed: cargo_categories with allowed = true; vehicle_categories without
// "other"), the three languages and the four steps.
const CARGO: [string, IconName][] = [
  ['general_goods', 'box'],
  ['agricultural_produce', 'sprout'],
  ['construction_materials', 'hammer'],
  ['household_furniture', 'sofa'],
  ['packaged_food_drinks', 'package'],
  ['electronics', 'cpu'],
  ['machinery_parts', 'settings'],
];
const VEHICLES = ['small_van', 'medium_truck', 'lorry'] as const;
const FACTS: [number, string, IconName][] = [
  [LANGUAGES.length, 'languages', 'globe'],
  [CARGO.length, 'cargo', 'package'],
  [VEHICLES.length, 'vehicles', 'truck'],
  [STEPS.length, 'steps', 'route'],
];

/**
 * The public landing page: what the service does, for whom and how, without invented numbers,
 * reviews or partner logos. Signed-in visitors stay here too (the header offers their dashboard).
 * Rhythm: a dark "night" hero with the animated route map, light sections for the facts, the app
 * and the features, a night timeline, light audience, trust and questions, an aurora call to action
 * and a night footer. Layout: a 12-column grid inside a 1200 px container.
 */
export default async function LandingPage() {
  const [lang, t] = await Promise.all([getLanguage(), getT()]);
  const signUp = (role: 'customer' | 'driver') => `/${lang}/sign-up?role=${role}`;

  return (
    <div className="flex flex-1 flex-col overflow-x-clip bg-canvas">
      <SiteHeader />

      <main>
        {/* ── Hero: words on the left, the route map on the right ───────────── */}
        <section className="night hero-night relative isolate overflow-hidden rounded-b-[2rem] sm:rounded-b-[3rem]">
          <Aurora />
          <div className="grid-lines" aria-hidden />
          <Container className="relative items-center gap-y-14 pb-16 pt-28 sm:pb-24 sm:pt-36 lg:pb-24 lg:pt-36">
            <div className="col-span-12 lg:col-span-6">
              <p className="animate-rise glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold text-white">
                <span className="h-2 w-2 rounded-full bg-sun" aria-hidden />
                {t('landing.hero.badge')}
              </p>
              <h1 className="t-hero animate-rise mt-6 text-white [animation-delay:80ms]">
                {t('landing.hero.title1')} <span className="accent-word text-sunrise text-[1.08em]">{t('landing.hero.title2')}</span>
              </h1>
              <p className="t-lead animate-rise mt-6 max-w-xl text-white/80 [animation-delay:160ms]">{t('landing.hero.subtitle')}</p>
              <div className="animate-rise mt-9 flex flex-wrap gap-3 [animation-delay:240ms]">
                <Link href={signUp('customer')} className="btn btn-sun">
                  {t('landing.hero.ctaPrimary')}
                  <Icon name="arrowRight" size={18} className="btn-arrow" />
                </Link>
                <Link href={signUp('driver')} className="btn btn-glass">
                  <Icon name="truck" size={18} />
                  {t('landing.hero.ctaSecondary')}
                </Link>
              </div>
              <ul className="animate-rise mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-white/80 [animation-delay:320ms]">
                <li className="flex items-center gap-2">
                  <Icon name="shield" size={16} className="text-aqua-300" />
                  {t('landing.trust.verified.title')}
                </li>
                <li className="flex items-center gap-2">
                  <Icon name="card" size={16} className="text-aqua-300" />
                  {t('landing.hero.note')}
                </li>
              </ul>
            </div>
            <div className="col-span-12 lg:col-span-6">
              <HeroMap />
            </div>
          </Container>
        </section>

        {/* ── Facts and the goods we move ──────────────────────────────────── */}
        <section aria-labelledby="facts-title" className="py-16 sm:py-20">
          <Container>
            <h2 id="facts-title" className="sr-only">
              {t('landing.facts.title')}
            </h2>
            <Spotlight as="ul" className="col-span-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {FACTS.map(([value, key, icon], i) => (
                <Reveal as="li" key={key} delay={i * 80} className="card spot p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3">
                    <span className="num text-4xl font-bold leading-none text-ink sm:text-5xl">
                      <CountOnView value={value} />
                    </span>
                    <span className="tile-aurora grid h-10 w-10 shrink-0 place-items-center rounded-xl">
                      <Icon name={icon} size={19} />
                    </span>
                  </div>
                  <p className="mt-3 text-sm font-medium leading-snug text-muted">{t(`landing.facts.${key}`)}</p>
                </Reveal>
              ))}
            </Spotlight>
          </Container>
          <div className="mt-14">
            <p className="t-eyebrow px-5 text-center text-brand-600">{t('landing.categories.title')}</p>
            <div className="marquee mt-5">
              {[false, true].map((copy) => (
                <ul key={String(copy)} className="marquee-track" aria-hidden={copy || undefined}>
                  {[...CARGO.map(([k, icon]) => [`cargo.${k}`, icon] as const), ...VEHICLES.map((v) => [`vehicleCategory.${v}`, 'truck'] as const)].map(([key, icon]) => (
                    <li key={key} className="flex items-center gap-2.5 whitespace-nowrap rounded-full border border-line bg-surface py-2 pl-2 pr-4 text-sm font-semibold text-ink-2 shadow-soft">
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-50 text-brand-600">
                        <Icon name={icon} size={15} />
                      </span>
                      {t(key)}
                    </li>
                  ))}
                </ul>
              ))}
            </div>
            <p className="mx-auto mt-5 max-w-2xl px-5 text-center text-sm text-muted">{t('landing.categories.body')}</p>
          </div>
        </section>

        {/* ── The app: real screenshots, in their own section ──────────────── */}
        <section id="app" className="relative isolate scroll-mt-24 overflow-hidden pb-6 pt-8 sm:pb-10">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-1/3 -z-10 mx-auto h-[30rem] max-w-5xl rounded-full bg-[radial-gradient(closest-side,rgb(59_123_255/0.2),rgb(139_92_246/0.12)_55%,transparent)] blur-2xl"
          />
          <Container className="gap-y-12 sm:gap-y-16">
            <SectionHead center eyebrow={t('landing.showcase.eyebrow')} title={t('landing.showcase.row1.title')} lead={t('landing.showcase.row1.body')} />
            <ul className="col-span-12 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
              {SCREENS.map((s, i) => (
                <Reveal as="li" key={s.key} delay={i * 90} className={i % 2 ? 'lg:mt-14' : ''}>
                  <Parallax speed={i % 2 ? 0.05 : -0.03}>
                    <Device src={s.src} alt={t(`landing.showcase.alt.${s.key}`)} />
                  </Parallax>
                  <h3 className="mt-6 text-center font-display text-base font-semibold text-ink sm:text-lg">{t(`landing.screens.${s.key}.title`)}</h3>
                  <p className="mx-auto mt-1 max-w-[16rem] text-center text-sm leading-relaxed text-muted">{t(`landing.screens.${s.key}.body`)}</p>
                </Reveal>
              ))}
            </ul>
            <p className="col-span-12 text-center text-xs text-muted">{t('landing.showcase.note')}</p>
          </Container>
        </section>

        {/* ── Features (bento) ─────────────────────────────────────────────── */}
        <Section id="features" eyebrow={t('landing.features.eyebrow')} title={t('landing.features.title')} lead={t('landing.features.lead')}>
          <Spotlight className="col-span-12 grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-12">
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
          </Spotlight>
        </Section>

        {/* ── How it works: a night timeline that fills as you scroll ──────── */}
        <section id="how" className="night relative isolate scroll-mt-24 overflow-hidden py-20 sm:py-28">
          <Aurora />
          <div className="grid-lines" aria-hidden />
          <Container className="relative gap-y-12 sm:gap-y-16">
            <SectionHead eyebrow={t('landing.how.title')} title={t('landing.how.heading')} lead={t('landing.how.subtitle')} />
            <div className="col-span-12">
              <StepTrack count={STEPS.length}>
                <Spotlight as="ol" className="relative grid gap-5 pl-[4.5rem] lg:grid-cols-4 lg:pl-0">
                  {STEPS.map(([s, icon], i) => (
                    <Reveal as="li" key={s} delay={i * 110} className="relative flex flex-col">
                      <span
                        data-step={i + 0.5}
                        className="step-dot absolute -left-[4.5rem] top-0 grid h-14 w-14 place-items-center rounded-2xl border border-line bg-night-900 text-brand-600 lg:static"
                      >
                        <Icon name={icon} size={24} />
                      </span>
                      <div className="card spot flex-1 p-6 lg:mt-6">
                        <span className="num text-sm font-semibold text-brand-600">{`0${i + 1}`}</span>
                        <h3 className="mt-2 font-display text-lg font-semibold text-ink">{t(`landing.how.${s}.title`)}</h3>
                        <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`landing.how.${s}.body`)}</p>
                      </div>
                    </Reveal>
                  ))}
                </Spotlight>
              </StepTrack>
            </div>
          </Container>
        </section>

        {/* ── Customers and drivers, side by side ─────────────────────────── */}
        <Section eyebrow={t('landing.audience.eyebrow')} title={t('landing.audience.title')}>
          <Spotlight className="col-span-12 grid gap-5 lg:grid-cols-2">
            <Reveal as="article" className="card spot flex flex-col p-7 sm:p-9">
              <span id="customers" className="block scroll-mt-28" />
              <span className="tile-aurora grid h-12 w-12 place-items-center rounded-2xl">
                <Icon name="package" size={24} />
              </span>
              <h3 className="mt-5 font-display text-2xl font-bold text-ink">{t('landing.customers.title')}</h3>
              <p className="mt-2 text-muted">{t('landing.customers.body')}</p>
              <PointList items={['p1', 'p2', 'p3', 'p4'].map((p) => t(`landing.customers.${p}`))} />
              <Link href={signUp('customer')} className="btn btn-primary mt-8 self-start">
                {t('landing.hero.ctaPrimary')}
                <Icon name="arrowRight" size={18} className="btn-arrow" />
              </Link>
            </Reveal>
            <Reveal as="article" delay={100} className="night spot relative isolate flex flex-col overflow-hidden rounded-[1.25rem] p-7 shadow-lift ring-1 ring-white/10 sm:p-9">
              <Aurora soft />
              <span id="drivers" className="block scroll-mt-28" />
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-[#1640b8]">
                <Icon name="truck" size={24} />
              </span>
              <h3 className="mt-5 font-display text-2xl font-bold text-ink">{t('landing.drivers.title')}</h3>
              <p className="mt-2 text-ink-2">{t('landing.drivers.body')}</p>
              <PointList items={['p1', 'p2', 'p3', 'p4'].map((p) => t(`landing.drivers.${p}`))} />
              <Link href={signUp('driver')} className="btn btn-sun mt-8 self-start">
                {t('landing.drivers.cta')}
                <Icon name="arrowRight" size={18} className="btn-arrow" />
              </Link>
            </Reveal>
          </Spotlight>
        </Section>

        {/* ── Trust and safety ────────────────────────────────────────────── */}
        <Section id="trust" eyebrow={t('landing.trust.eyebrow')} title={t('landing.trust.title')} lead={t('landing.trust.lead')} tinted>
          <Spotlight as="ul" className="col-span-12 grid gap-4 sm:gap-5 md:grid-cols-3">
            {(
              [
                ['verified', 'shield'],
                ['payments', 'checkCircle'],
                ['privacy', 'lock'],
              ] as [string, IconName][]
            ).map(([k, icon], i) => (
              <Reveal as="li" key={k} delay={i * 90} className="card spot card-hover p-6 sm:p-7">
                <span className="tile-aurora grid h-12 w-12 place-items-center rounded-2xl">
                  <Icon name={icon} size={22} />
                </span>
                <h3 className="mt-5 font-display text-lg font-semibold text-ink">{t(`landing.trust.${k}.title`)}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`landing.trust.${k}.body`)}</p>
              </Reveal>
            ))}
          </Spotlight>
        </Section>

        {/* ── Questions and answers ───────────────────────────────────────── */}
        <section id="faq" className="scroll-mt-20 py-20 sm:py-28">
          <Container className="gap-y-10">
            <Reveal className="col-span-12 self-start lg:sticky lg:top-28 lg:col-span-4">
              <p className="t-eyebrow text-brand-600">{t('landing.faq.eyebrow')}</p>
              <h2 className="t-h2 mt-3 text-ink">{t('landing.faq.title')}</h2>
              <p className="t-lead mt-4 text-muted">{t('landing.faq.lead')}</p>
            </Reveal>
            <div className="col-span-12 grid gap-3 lg:col-span-7 lg:col-start-6">
              {FAQ.map((k) => (
                <details key={k} className="faq group card overflow-hidden transition-[border-color,box-shadow] open:border-brand-500/40 open:shadow-lift">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold text-ink transition hover:text-brand-600 sm:px-6 [&::-webkit-details-marker]:hidden">
                    {t(`landing.faq.items.${k}.q`)}
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600 transition-transform duration-300 group-open:rotate-45 group-open:bg-primary group-open:text-white">
                      <Icon name="plus" size={16} strokeWidth={2.5} />
                    </span>
                  </summary>
                  <p className="px-5 pb-5 text-[15px] leading-relaxed text-muted sm:px-6">{t(`landing.faq.items.${k}.a`)}</p>
                </details>
              ))}
            </div>
          </Container>
        </section>

        {/* ── Final call to action ────────────────────────────────────────── */}
        <section className="pb-20 sm:pb-28">
          <Container>
            <Reveal className="night ring-aurora relative isolate col-span-12 overflow-hidden rounded-[2rem] px-7 py-16 text-center shadow-lift sm:px-12 sm:py-24">
              <Aurora />
              <div className="grid-lines" aria-hidden />
              <div className="relative mx-auto max-w-2xl">
                <BrandMark size={52} className="mx-auto" />
                <h2 className="t-h2 mt-6 text-white">{t('landing.final.title')}</h2>
                <p className="t-lead mt-4 text-white/80">{t('landing.final.body')}</p>
                <div className="mt-9 flex flex-wrap justify-center gap-3">
                  <Link href={signUp('customer')} className="btn btn-sun">
                    {t('landing.hero.ctaPrimary')}
                    <Icon name="arrowRight" size={18} className="btn-arrow" />
                  </Link>
                  <Link href={signUp('driver')} className="btn btn-glass">
                    <Icon name="truck" size={18} />
                    {t('landing.hero.ctaSecondary')}
                  </Link>
                </div>
              </div>
            </Reveal>
          </Container>
        </section>
      </main>

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer className="night relative isolate overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgb(139_92_246/0.6),rgb(34_211_238/0.6),transparent)]" />
        <Container className="gap-y-10 py-16">
          <div className="col-span-12 lg:col-span-4">
            <Link href={`/${lang}`} className="inline-flex items-center gap-2.5">
              <BrandMark size={38} />
              <span className="font-display text-lg font-bold tracking-tight text-ink">{t('app.name')}</span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">{t('app.tagline')}</p>
            <Link href={signUp('customer')} className="btn btn-sun mt-6 px-5 py-2.5 text-sm">
              {t('landing.hero.ctaPrimary')}
              <Icon name="arrowRight" size={16} className="btn-arrow" />
            </Link>
          </div>
          <FooterColumn title={t('landing.footer.service')}>
            <FooterLink href="#app">{t('landing.nav.app')}</FooterLink>
            <FooterLink href="#features">{t('landing.nav.features')}</FooterLink>
            <FooterLink href="#how">{t('landing.nav.how')}</FooterLink>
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

/** Three slowly drifting colour fields (decoration). */
function Aurora({ soft = false }: { soft?: boolean }) {
  return (
    <div aria-hidden className={`aurora ${soft ? 'opacity-60' : ''}`}>
      <span />
      <span />
      <span />
    </div>
  );
}

/** The 1200 px container with a 12-column grid. */
function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto grid w-full max-w-[1200px] grid-cols-12 gap-x-4 px-5 sm:gap-x-6 sm:px-8 ${className}`}>{children}</div>;
}

/** Eyebrow, title and optional lead of a section. */
function SectionHead({ eyebrow, title, lead, center = false }: { eyebrow: string; title: string; lead?: string; center?: boolean }) {
  return (
    <Reveal className={center ? 'col-span-12 mx-auto max-w-3xl text-center' : 'col-span-12 lg:col-span-8'}>
      <p className="t-eyebrow text-brand-600">{eyebrow}</p>
      <h2 className="t-h2 mt-3 text-ink">{title}</h2>
      {lead && <p className="t-lead mt-4 text-muted">{lead}</p>}
    </Reveal>
  );
}

/** A section with an eyebrow, a title and an optional lead, on the 12-column grid. */
function Section({ id, eyebrow, title, lead, tinted = false, children }: { id?: string; eyebrow: string; title: string; lead?: string; tinted?: boolean; children: ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-20 py-20 sm:py-28 ${tinted ? 'bg-wash' : ''}`}>
      <Container className="gap-y-10 sm:gap-y-12">
        <SectionHead eyebrow={eyebrow} title={title} lead={lead} />
        {children}
      </Container>
    </section>
  );
}

/** A bento card: icon, title, text and an optional small visual. */
function Bento({ className = '', icon, title, body, delay = 0, children }: { className?: string; icon: IconName; title: string; body: string; delay?: number; children?: ReactNode }) {
  return (
    <Reveal delay={delay} className={`card spot flex flex-col gap-5 p-6 sm:p-7 ${className}`}>
      <span className="tile-aurora grid h-11 w-11 place-items-center rounded-2xl">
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
    <div className="grid items-center gap-4 rounded-2xl border border-line bg-wash p-5 sm:grid-cols-[1fr_auto_1fr]" aria-hidden>
      <ul className="grid gap-2">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex items-center gap-2.5 rounded-xl border border-dashed border-line bg-surface px-3 py-2.5 text-sm text-muted" style={{ opacity: 1 - i * 0.22 }}>
            <Icon name="truck" size={16} />
            {t('landing.features.price.bid')}
            <span className="ml-auto h-2 w-10 rounded-full bg-line" />
          </li>
        ))}
      </ul>
      <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-brand-50 text-brand-600 max-sm:rotate-90">
        <Icon name="arrowRight" size={18} />
      </span>
      <div className="night rounded-2xl p-4 shadow-lift ring-1 ring-white/10 [background:linear-gradient(135deg,#0c1440,#1f3aa8_60%,#5b3fd0)]">
        <p className="text-sm text-ink-2">{t('landing.features.price.yours')}</p>
        <p className="mt-2 flex items-center gap-2 font-display text-lg font-bold text-white">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-success text-white">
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
    <div className="device relative mx-auto w-full max-w-[16.5rem] rounded-[2.4rem] bg-[#0b1220] p-[0.45rem] shadow-[0_40px_70px_-30px_rgb(10_27_77/0.65)] ring-1 ring-black/10 transition duration-500 hover:-translate-y-1.5">
      <span aria-hidden className="absolute left-1/2 top-[0.9rem] z-10 h-[1.05rem] w-[30%] -translate-x-1/2 rounded-full bg-[#0b1220]" />
      {/* eslint-disable-next-line @next/next/no-img-element -- a static screenshot in public/; no optimiser needed */}
      <img src={src} alt={alt} width={780} height={1688} loading="lazy" decoding="async" className="block h-auto w-full rounded-[1.95rem] bg-canvas" />
    </div>
  );
}

function PointList({ items }: { items: string[] }) {
  return (
    <ul className="mt-6 grid gap-3">
      {items.map((p) => (
        <li key={p} className="flex items-center gap-3 font-medium text-ink-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600">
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
      <div className="mt-4 grid gap-3">{children}</div>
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
