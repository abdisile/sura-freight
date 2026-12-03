import { LANGUAGE_NAMES, LANGUAGES } from '@freight/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { BrandMark, Icon, type IconName } from '@/components/icons';
import { HeroMap } from '@/components/landing/HeroMap';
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
const FACTS: [number, string][] = [
  [LANGUAGES.length, 'languages'],
  [CARGO.length, 'cargo'],
  [VEHICLES.length, 'vehicles'],
  [STEPS.length, 'steps'],
];

/**
 * The public landing page: what the service does, for whom and how, without invented numbers,
 * reviews or partner logos. Signed-in visitors stay here too (the header offers their dashboard).
 * Solid colours only: white sections (charcoal in the dark theme) with a quiet grey band for rhythm,
 * hairline borders, one brand blue, and amber only on the main call to action. Motion is limited to
 * short fades on scroll and the route map drawing itself in the hero.
 */
export default async function LandingPage() {
  const [lang, t] = await Promise.all([getLanguage(), getT()]);
  const signUp = (role: 'customer' | 'driver') => `/${lang}/sign-up?role=${role}`;

  return (
    <div className="flex flex-1 flex-col bg-canvas">
      <SiteHeader />

      <main>
        {/* ── Hero: words on the left, the route map on the right ───────────── */}
        <section className="pb-16 pt-28 sm:pb-20 sm:pt-36 lg:pb-24">
          <Container className="items-center gap-y-14">
            <div className="col-span-12 lg:col-span-6">
              <p className="animate-rise inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm font-medium text-ink-2">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden />
                {t('landing.hero.badge')}
              </p>
              <h1 className="t-display animate-rise mt-6 text-ink [animation-delay:60ms]">
                {t('landing.hero.title1')} <span className="text-brand-600">{t('landing.hero.title2')}</span>
              </h1>
              <p className="t-lead animate-rise mt-6 max-w-xl text-muted [animation-delay:120ms]">{t('landing.hero.subtitle')}</p>
              <div className="animate-rise mt-9 flex flex-wrap gap-3 [animation-delay:180ms]">
                <Link href={signUp('customer')} className="btn btn-sun">
                  {t('landing.hero.ctaPrimary')}
                  <Icon name="arrowRight" size={18} className="btn-arrow" />
                </Link>
                <Link href={signUp('driver')} className="btn btn-outline">
                  <Icon name="truck" size={18} />
                  {t('landing.hero.ctaSecondary')}
                </Link>
              </div>
              <ul className="animate-rise mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-ink-2 [animation-delay:240ms]">
                <li className="flex items-center gap-2">
                  <Icon name="shield" size={16} className="text-brand-600" />
                  {t('landing.trust.verified.title')}
                </li>
                <li className="flex items-center gap-2">
                  <Icon name="card" size={16} className="text-brand-600" />
                  {t('landing.hero.note')}
                </li>
              </ul>
            </div>
            <div className="col-span-12 lg:col-span-6">
              <HeroMap />
            </div>
          </Container>
        </section>

        {/* ── Product facts: plain numbers in a ruled row ───────────────────── */}
        <section aria-labelledby="facts-title" className="border-y border-line">
          <h2 id="facts-title" className="sr-only">
            {t('landing.facts.title')}
          </h2>
          <ul className="mx-auto grid max-w-[1200px] grid-cols-2 lg:grid-cols-4">
            {FACTS.map(([value, key], i) => (
              <li
                key={key}
                className={`px-5 py-8 sm:px-8 ${i % 2 ? 'border-l border-line' : ''} ${i > 1 ? 'border-t border-line lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}
              >
                <p className="num text-4xl font-bold tracking-tight text-ink">{value}</p>
                <p className="mt-1.5 text-sm text-muted">{t(`landing.facts.${key}`)}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* ── The app: real screenshots ──────────────────────────────────────── */}
        <section id="app" className="scroll-mt-24 py-20 sm:py-28">
          <Container className="gap-y-12 sm:gap-y-14">
            <SectionHead center eyebrow={t('landing.showcase.eyebrow')} title={t('landing.showcase.row1.title')} lead={t('landing.showcase.row1.body')} />
            <ul className="col-span-12 grid grid-cols-2 gap-x-5 gap-y-12 sm:gap-x-8 lg:grid-cols-4">
              {SCREENS.map((s, i) => (
                <Reveal as="li" key={s.key} delay={i * 70}>
                  <Device src={s.src} alt={t(`landing.showcase.alt.${s.key}`)} />
                  <h3 className="t-h3 mt-6 text-center text-ink">{t(`landing.screens.${s.key}.title`)}</h3>
                  <p className="mx-auto mt-1.5 max-w-[16rem] text-center text-sm leading-relaxed text-muted">{t(`landing.screens.${s.key}.body`)}</p>
                </Reveal>
              ))}
            </ul>
            <p className="col-span-12 text-center text-xs text-muted">{t('landing.showcase.note')}</p>
          </Container>
        </section>

        {/* ── Features ──────────────────────────────────────────────────────── */}
        <Section id="features" eyebrow={t('landing.features.eyebrow')} title={t('landing.features.title')} lead={t('landing.features.lead')} border>
          <ul className="col-span-12 grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
            <Feature icon="card" title={t('landing.features.price.title')} body={t('landing.features.price.body')}>
              <PriceVisual t={t} />
            </Feature>
            <Feature icon="shield" title={t('landing.features.verified.title')} body={t('landing.features.verified.body')} delay={60}>
              <Tags items={(['licence', 'vehicle', 'documents'] as const).map((k) => t(`landing.features.verified.${k}`))} icon="check" />
            </Feature>
            <Feature icon="wallet" title={t('landing.features.pay.title')} body={t('landing.features.pay.body')} delay={120}>
              <Tags items={[t('landing.features.pay.bank'), t('landing.features.pay.mobile')]} />
            </Feature>
            <Feature icon="route" title={t('landing.features.track.title')} body={t('landing.features.track.body')} />
            <Feature icon="lock" title={t('landing.features.privacy.title')} body={t('landing.features.privacy.body')} delay={60} />
            <Feature icon="globe" title={t('landing.features.languages.title')} body={t('landing.features.languages.body')} delay={120}>
              <ul className="flex flex-wrap gap-2">
                {LANGUAGES.map((code) => (
                  <li key={code} lang={code} className="rounded-md border border-line px-2.5 py-1 text-sm font-medium text-ink-2">
                    {LANGUAGE_NAMES[code]}
                  </li>
                ))}
              </ul>
            </Feature>
          </ul>
          <Reveal className="col-span-12 mt-2 grid gap-6 rounded-2xl border border-line p-6 sm:p-8 lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] lg:gap-10">
            <div>
              <h3 className="t-h3 text-ink">{t('landing.categories.title')}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{t('landing.categories.body')}</p>
            </div>
            <ul className="flex flex-wrap content-start gap-2">
              {[...CARGO.map(([k, icon]) => [`cargo.${k}`, icon] as const), ...VEHICLES.map((v) => [`vehicleCategory.${v}`, 'truck'] as const)].map(([key, icon]) => (
                <li key={key} className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink-2">
                  <Icon name={icon} size={16} className="text-brand-600" />
                  {t(key)}
                </li>
              ))}
            </ul>
          </Reveal>
        </Section>

        {/* ── How it works: four steps on a quiet grey band ─────────────────── */}
        <section id="how" className="scroll-mt-24 border-y border-line bg-wash py-20 sm:py-28">
          <Container className="gap-y-12 sm:gap-y-14">
            <SectionHead eyebrow={t('landing.how.title')} title={t('landing.how.heading')} lead={t('landing.how.subtitle')} />
            <Reveal className="steps col-span-12">
              <ol className="relative grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
                <span aria-hidden className="steps-line absolute left-5 right-[calc(25%-2.375rem)] top-5 hidden h-px bg-brand-600 lg:block" />
                {STEPS.map(([s, icon], i) => (
                  <li key={s} className="relative">
                    <span className="relative grid h-10 w-10 place-items-center rounded-full border border-brand-600 bg-surface font-display text-sm font-bold text-brand-600">
                      {i + 1}
                    </span>
                    <h3 className="t-h3 mt-5 flex items-center gap-2 text-ink">
                      <Icon name={icon} size={18} className="text-brand-600" />
                      {t(`landing.how.${s}.title`)}
                    </h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`landing.how.${s}.body`)}</p>
                  </li>
                ))}
              </ol>
            </Reveal>
          </Container>
        </section>

        {/* ── Customers and drivers, side by side ─────────────────────────── */}
        <Section eyebrow={t('landing.audience.eyebrow')} title={t('landing.audience.title')}>
          <div className="col-span-12 grid gap-5 lg:grid-cols-2">
            <Reveal as="article" className="card flex flex-col p-7 sm:p-9">
              <span id="customers" className="block scroll-mt-28" />
              <IconTile icon="package" />
              <h3 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink">{t('landing.customers.title')}</h3>
              <p className="mt-2 text-muted">{t('landing.customers.body')}</p>
              <PointList items={['p1', 'p2', 'p3', 'p4'].map((p) => t(`landing.customers.${p}`))} />
              <Link href={signUp('customer')} className="btn btn-primary mt-8 self-start">
                {t('landing.hero.ctaPrimary')}
                <Icon name="arrowRight" size={18} className="btn-arrow" />
              </Link>
            </Reveal>
            <Reveal as="article" delay={80} className="card flex flex-col p-7 sm:p-9">
              <span id="drivers" className="block scroll-mt-28" />
              <IconTile icon="truck" />
              <h3 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink">{t('landing.drivers.title')}</h3>
              <p className="mt-2 text-muted">{t('landing.drivers.body')}</p>
              <PointList items={['p1', 'p2', 'p3', 'p4'].map((p) => t(`landing.drivers.${p}`))} />
              <Link href={signUp('driver')} className="btn btn-outline mt-8 self-start">
                {t('landing.drivers.cta')}
                <Icon name="arrowRight" size={18} className="btn-arrow" />
              </Link>
            </Reveal>
          </div>
        </Section>

        {/* ── Trust and safety ────────────────────────────────────────────── */}
        <Section id="trust" eyebrow={t('landing.trust.eyebrow')} title={t('landing.trust.title')} lead={t('landing.trust.lead')} border>
          <ul className="col-span-12 grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-3">
            {(
              [
                ['verified', 'shield'],
                ['payments', 'checkCircle'],
                ['privacy', 'lock'],
              ] as [string, IconName][]
            ).map(([k, icon], i) => (
              <Reveal as="li" key={k} delay={i * 70} className="bg-surface p-7 sm:p-8">
                <IconTile icon={icon} />
                <h3 className="t-h3 mt-5 text-ink">{t(`landing.trust.${k}.title`)}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`landing.trust.${k}.body`)}</p>
              </Reveal>
            ))}
          </ul>
        </Section>

        {/* ── Questions and answers ───────────────────────────────────────── */}
        <section id="faq" className="scroll-mt-20 border-t border-line py-20 sm:py-28">
          <Container className="gap-y-10">
            <Reveal className="col-span-12 self-start lg:sticky lg:top-28 lg:col-span-4">
              <p className="t-eyebrow text-brand-600">{t('landing.faq.eyebrow')}</p>
              <h2 className="t-h2 mt-3 text-ink">{t('landing.faq.title')}</h2>
              <p className="t-lead mt-4 text-muted">{t('landing.faq.lead')}</p>
            </Reveal>
            <div className="col-span-12 border-t border-line lg:col-span-7 lg:col-start-6">
              {FAQ.map((k) => (
                <details key={k} className="faq group border-b border-line">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-display text-[17px] font-semibold text-ink transition-colors hover:text-brand-600 [&::-webkit-details-marker]:hidden">
                    {t(`landing.faq.items.${k}.q`)}
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-ink-2 transition-transform duration-200 group-open:rotate-45">
                      <Icon name="plus" size={15} strokeWidth={2.25} />
                    </span>
                  </summary>
                  <div className="pb-6 pr-10">
                    <p className="text-[15px] leading-relaxed text-muted">{t(`landing.faq.items.${k}.a`)}</p>
                  </div>
                </details>
              ))}
            </div>
          </Container>
        </section>

        {/* ── Final call to action: one solid blue panel ───────────────────── */}
        <section className="pb-20 sm:pb-28">
          <Container>
            <Reveal className="col-span-12 rounded-2xl bg-banner px-7 py-14 text-center sm:px-12 sm:py-20">
              <div className="mx-auto max-w-2xl">
                <BrandMark size={44} variant="onBlue" className="mx-auto" />
                <h2 className="t-h2 mt-6 text-white">{t('landing.final.title')}</h2>
                <p className="t-lead mt-4 text-white/85">{t('landing.final.body')}</p>
                <div className="mt-9 flex flex-wrap justify-center gap-3">
                  <Link href={signUp('customer')} className="btn btn-sun">
                    {t('landing.hero.ctaPrimary')}
                    <Icon name="arrowRight" size={18} className="btn-arrow" />
                  </Link>
                  <Link href={signUp('driver')} className="btn btn-on-blue">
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
      <footer className="border-t border-line bg-wash">
        <Container className="gap-y-10 py-14">
          <div className="col-span-12 lg:col-span-4">
            <Link href={`/${lang}`} className="inline-flex items-center gap-2.5">
              <BrandMark size={34} />
              <span className="font-display text-lg font-bold tracking-tight text-ink">{t('app.name')}</span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">{t('app.tagline')}</p>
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
function Section({ id, eyebrow, title, lead, border = false, children }: { id?: string; eyebrow: string; title: string; lead?: string; border?: boolean; children: ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-20 py-20 sm:py-28 ${border ? 'border-t border-line' : ''}`}>
      <Container className="gap-y-10 sm:gap-y-12">
        <SectionHead eyebrow={eyebrow} title={title} lead={lead} />
        {children}
      </Container>
    </section>
  );
}

/** The brand-tinted icon square used on cards. */
function IconTile({ icon }: { icon: IconName }) {
  return (
    <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-600">
      <Icon name={icon} size={21} />
    </span>
  );
}

/** A feature card: icon, title, text and an optional small detail at the bottom. */
function Feature({ icon, title, body, delay = 0, children }: { icon: IconName; title: string; body: string; delay?: number; children?: ReactNode }) {
  return (
    <Reveal as="li" delay={delay} className="card flex flex-col gap-5 p-6 sm:p-7">
      <IconTile icon={icon} />
      <div>
        <h3 className="t-h3 text-ink">{title}</h3>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{body}</p>
      </div>
      {children && <div className="mt-auto">{children}</div>}
    </Reveal>
  );
}

function Tags({ items, icon }: { items: string[]; icon?: IconName }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item} className="inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-sm font-medium text-ink-2">
          {icon && <Icon name={icon} size={14} strokeWidth={2.5} className="text-success" />}
          {item}
        </li>
      ))}
    </ul>
  );
}

/** Private bids become one price (no amounts: the point is the shape of the process). */
function PriceVisual({ t }: { t: T }) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3" aria-hidden>
      <ul className="grid gap-1.5">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex items-center gap-2 rounded-md border border-dashed border-line-strong px-2.5 py-1.5 text-xs text-muted">
            <Icon name="truck" size={13} />
            {t('landing.features.price.bid')}
          </li>
        ))}
      </ul>
      <Icon name="arrowRight" size={16} className="text-muted" />
      <div className="rounded-lg bg-primary px-3 py-3 text-white">
        <p className="text-xs text-white/85">{t('landing.features.price.yours')}</p>
        <p className="mt-1 flex items-center gap-1.5 font-display text-sm font-semibold">
          <Icon name="check" size={14} strokeWidth={3} />
          {t('landing.features.price.one')}
        </p>
      </div>
    </div>
  );
}

/** A phone frame around a real screenshot; width and height are set, so nothing shifts as it loads. */
function Device({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="device relative mx-auto w-full max-w-[15.5rem] rounded-[2.2rem] bg-[#0f1115] p-[0.4rem] shadow-[0_24px_48px_-28px_rgb(16_24_40/0.45)]">
      <span aria-hidden className="absolute left-1/2 top-[0.85rem] z-10 h-[1rem] w-[30%] -translate-x-1/2 rounded-full bg-[#0f1115]" />
      {/* eslint-disable-next-line @next/next/no-img-element -- a static screenshot in public/; no optimiser needed */}
      <img src={src} alt={alt} width={780} height={1688} loading="lazy" decoding="async" className="block h-auto w-full rounded-[1.85rem] bg-canvas" />
    </div>
  );
}

function PointList({ items }: { items: string[] }) {
  return (
    <ul className="mt-6 grid gap-3">
      {items.map((p) => (
        <li key={p} className="flex items-start gap-3 text-ink-2">
          <Icon name="check" size={18} strokeWidth={2.5} className="mt-0.5 shrink-0 text-brand-600" />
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
    <Link href={href} className={`w-fit text-muted transition-colors hover:text-ink ${small ? 'text-xs' : 'text-sm'}`}>
      {children}
    </Link>
  );
}
