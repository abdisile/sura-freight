import { LANGUAGES } from '@freight/shared';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

import { BrandMark, Icon, type IconName } from '@/components/icons';
import { CountOnView, Magnetic, RouteLine, ScrollProgress, StepTrack, Tilt } from '@/components/landing/Motion';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Reveal } from '@/components/Reveal';
import { StickyHeader } from '@/components/StickyHeader';
import { getLanguage, getT } from '@/lib/i18n';

type T = Awaited<ReturnType<typeof getT>>;

/** Staggered entrance for hero elements. */
const rise = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

// The cargo the service carries (hazardous materials and live animals are not allowed, D-19).
const CARGO: { key: string; icon: IconName }[] = [
  { key: 'general_goods', icon: 'box' },
  { key: 'construction_materials', icon: 'hammer' },
  { key: 'agricultural_produce', icon: 'sprout' },
  { key: 'household_furniture', icon: 'sofa' },
  { key: 'packaged_food_drinks', icon: 'package' },
  { key: 'electronics', icon: 'cpu' },
  { key: 'machinery_parts', icon: 'settings' },
];

// Vehicle sizes offered, and the steps from request to delivery (shown and counted on the page).
const VEHICLES = ['small_van', 'medium_truck', 'lorry'] as const;
const STEPS: [string, IconName][] = [
  ['s1', 'pin'],
  ['s2', 'users'],
  ['s3', 'card'],
  ['s4', 'route'],
];

// Regions for the marquee (names come from the translations).
const REGIONS = ['addis_ababa', 'oromia', 'amhara', 'sidama', 'dire_dawa', 'tigray', 'somali', 'afar', 'harari', 'central_ethiopia', 'south_ethiopia', 'south_west_ethiopia', 'gambela', 'benishangul_gumuz'];

export default async function LandingPage() {
  const [lang, t] = await Promise.all([getLanguage(), getT()]);
  const signUp = (role: 'customer' | 'driver') => `/${lang}/sign-up?role=${role}`;

  return (
    <div className="flex flex-1 flex-col overflow-x-clip bg-canvas">
      <ScrollProgress />
      <StickyHeader>
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Link href={`/${lang}`} className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight">
            <BrandMark size={38} variant="onBlue" />
            <span className="hidden whitespace-nowrap sm:inline">{t('app.name')}</span>
          </Link>
          <nav className="hidden items-center gap-1 text-sm font-semibold md:flex" aria-label={t('landing.nav.how')}>
            <a href="#how" className="rounded-full px-4 py-2 opacity-85 transition hover:bg-current/10 hover:opacity-100">{t('landing.nav.how')}</a>
            <a href="#customers" className="rounded-full px-4 py-2 opacity-85 transition hover:bg-current/10 hover:opacity-100">{t('landing.nav.customers')}</a>
            <a href="#drivers" className="rounded-full px-4 py-2 opacity-85 transition hover:bg-current/10 hover:opacity-100">{t('landing.nav.drivers')}</a>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher current={lang} label={t('language.label')} />
            <Link href={`/${lang}/sign-in`} className="btn btn-light whitespace-nowrap px-4 py-2 text-sm ring-1 ring-black/5 sm:px-5 sm:py-2.5">
              {t('auth.signIn')}
            </Link>
          </div>
        </div>
      </StickyHeader>

      {/* ── Hero: blue field with a curved bottom and two example phones ─── */}
      <section className="bg-hero hero-circles relative overflow-hidden rounded-b-[2rem] pb-28 pt-28 sm:rounded-b-[3rem] sm:pt-32 lg:pb-40">
        <div className="hero-dots pointer-events-none absolute inset-0 opacity-30" aria-hidden />
        <div className="mesh" aria-hidden>
          <span />
          <span />
          <span />
        </div>

        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="inline-flex animate-rise items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-sm font-semibold text-white backdrop-blur" style={rise(80)}>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sun opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-sun" />
              </span>
              {t('landing.hero.badge')}
            </p>
            <h1 className="mt-6 max-w-2xl animate-rise font-display text-[2.6rem] font-bold leading-[1.05] tracking-tight text-white sm:text-6xl" style={rise(160)}>
              <Words text={t('landing.hero.title1')} />{' '}
              <Words text={t('landing.hero.title2')} from={t('landing.hero.title1').split(' ').length} className="accent-word text-[1.08em]" wordClassName="text-gradient-light pr-[0.08em]" />
            </h1>
            <p className="mt-6 max-w-lg animate-rise text-base leading-relaxed text-white/85 sm:text-lg" style={rise(260)}>
              {t('landing.hero.subtitle')}
            </p>
            <div className="mt-8 flex animate-rise flex-wrap items-center gap-3" style={rise(360)}>
              <Magnetic>
                <Link href={signUp('customer')} className="btn btn-sun">
                  {t('landing.hero.ctaPrimary')}
                  <Icon name="arrowRight" size={18} className="btn-arrow" />
                </Link>
              </Magnetic>
              <Magnetic>
                <Link href={signUp('driver')} className="btn btn-glass">
                  <Icon name="truck" size={18} />
                  {t('landing.hero.ctaSecondary')}
                </Link>
              </Magnetic>
            </div>
            <p className="mt-5 flex animate-rise items-center gap-2 text-sm text-white/75" style={rise(440)}>
              <Icon name="shield" size={16} />
              {t('landing.hero.note')}
            </p>
          </div>

          <div className="relative mx-auto flex w-full max-w-[34rem] justify-center gap-5 sm:gap-6">
            <div className="animate-rise" style={rise(300)}>
              <Tilt>
                <div className="animate-float">
                  <HomePhone t={t} />
                </div>
              </Tilt>
            </div>
            <div className="mt-14 hidden animate-rise sm:block" style={rise(480)}>
              <Tilt strength={8}>
                <div className="animate-float-slow">
                  <TrackPhone t={t} />
                </div>
              </Tilt>
            </div>
          </div>
        </div>

      </section>

      {/* ── What we move ──────────────────────────────────────────────────── */}
      <section className="relative z-10 mx-auto -mt-16 w-full max-w-7xl px-5 sm:px-8">
        <Reveal className="card px-5 py-7 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">{t('landing.categories.title')}</h2>
              <p className="mt-2 text-muted">{t('landing.categories.body')}</p>
            </div>
            <ul className="flex flex-wrap gap-2 text-sm font-semibold">
              {VEHICLES.map((v) => (
                <li key={v} className="flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-brand-700">
                  <Icon name="truck" size={15} />
                  {t(`vehicleCategory.${v}`)}
                </li>
              ))}
            </ul>
          </div>
          <ul className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {CARGO.map((c, i) => (
              <Reveal as="li" key={c.key} delay={i * 60} className="group flex flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-5 text-center transition duration-300 hover:-translate-y-1 hover:border-brand-500 hover:shadow-lift">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600 transition duration-300 group-hover:-rotate-6 group-hover:scale-110 group-hover:bg-brand-600 group-hover:text-white">
                  <Icon name={c.icon} size={26} />
                </span>
                <span className="text-sm font-semibold leading-tight text-ink">{t(`cargo.${c.key}`)}</span>
              </Reveal>
            ))}
          </ul>
        </Reveal>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {(
            [
              ['languages', LANGUAGES.length, 'globe'],
              ['cargo', CARGO.length, 'box'],
              ['vehicles', VEHICLES.length, 'truck'],
              ['steps', STEPS.length, 'route'],
            ] as [string, number, IconName][]
          ).map(([k, n, icon], i) => (
            <Reveal as="li" key={k} delay={i * 90} className="group flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:shadow-lift sm:p-5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 transition duration-300 group-hover:bg-brand-600 group-hover:text-white">
                <Icon name={icon} size={22} />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-3xl font-bold leading-none text-ink">
                  <CountOnView value={n} />
                </span>
                <span className="mt-1 block text-sm font-medium leading-tight text-muted">{t(`landing.facts.${k}`)}</span>
              </span>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* ── Marquee: what we carry and where (names only, no claims) ───────── */}
      <section aria-label={t('landing.categories.title')} className="mt-14 grid gap-3">
        <Marquee items={CARGO.map((c) => ({ icon: c.icon, text: t(`cargo.${c.key}`) }))} />
        <Marquee reverse items={REGIONS.map((r) => ({ icon: 'pin' as IconName, text: t(`region.${r}`) }))} />
      </section>

      {/* ── How it works ──────────────────────────────────────────────────── */}
      <section id="how" className="mx-auto w-full max-w-7xl scroll-mt-24 px-5 py-20 sm:px-8 sm:py-28">
        <Reveal className="max-w-2xl">
          <h2 className="text-gradient font-display text-3xl font-bold sm:text-5xl">{t('landing.how.title')}</h2>
          <p className="mt-3 text-lg text-muted">{t('landing.how.subtitle')}</p>
        </Reveal>
        <div className="mt-10 sm:mt-12">
          <RouteLine labels={[t('landing.route.from'), t('landing.route.to')]} />
        </div>
        <StepTrack count={STEPS.length}>
          <ol className="relative mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([s, icon], i) => (
              <Reveal as="li" key={s} delay={i * 120} className="card card-hover group relative p-6">
                <div className="flex items-center justify-between">
                  <span data-step={i + 0.5} className="step-dot grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                    <Icon name={icon} size={26} />
                  </span>
                  <span className="num text-4xl font-bold text-brand-100 transition-colors duration-300 group-hover:text-brand-200">{`0${i + 1}`}</span>
                </div>
                <h3 className="mt-5 font-display text-lg font-semibold text-ink">{t(`landing.how.${s}.title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t(`landing.how.${s}.body`)}</p>
              </Reveal>
            ))}
          </ol>
        </StepTrack>
      </section>

      {/* ── The app: real screenshots (example data), no store badges until D-53 ─ */}
      <section className="mx-auto w-full max-w-7xl px-5 pb-20 sm:px-8 sm:pb-28">
        <Showcase
          eyebrow={t('landing.showcase.eyebrow')}
          title={t('landing.showcase.row1.title')}
          body={t('landing.showcase.row1.body')}
          features={(['f1', 'f2', 'f3', 'f4'] as const).map((f, i) => ({ icon: (['package', 'card', 'wallet', 'list'] as IconName[])[i], text: t(`landing.showcase.row1.${f}`) }))}
          shots={[
            { src: '/marketing/app-home.png', alt: t('landing.showcase.alt.home') },
            { src: '/marketing/app-booking.png', alt: t('landing.showcase.alt.booking') },
          ]}
          note={t('landing.showcase.note')}
        />
        <Showcase
          reverse
          eyebrow={t('landing.showcase.eyebrow')}
          title={t('landing.showcase.row2.title')}
          body={t('landing.showcase.row2.body')}
          features={(['f1', 'f2', 'f3', 'f4'] as const).map((f, i) => ({ icon: (['search', 'lock', 'pin', 'camera'] as IconName[])[i], text: t(`landing.showcase.row2.${f}`) }))}
          shots={[
            { src: '/marketing/app-tracking.png', alt: t('landing.showcase.alt.tracking') },
            { src: '/marketing/app-jobs.png', alt: t('landing.showcase.alt.jobs') },
          ]}
        />
      </section>

      {/* ── Customers and drivers ─────────────────────────────────────────── */}
      <section className="mx-auto grid w-full max-w-7xl gap-6 px-5 sm:px-8 lg:grid-cols-2">
        <Reveal className="card scroll-mt-24 overflow-hidden" as="article">
          <div id="customers" className="p-7 sm:p-9">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-600 text-white">
              <Icon name="package" size={26} />
            </span>
            <h2 className="mt-5 font-display text-2xl font-bold text-ink sm:text-3xl">{t('landing.customers.title')}</h2>
            <p className="mt-2 text-muted">{t('landing.customers.body')}</p>
            <PointList items={['p1', 'p2', 'p3', 'p4'].map((p) => t(`landing.customers.${p}`))} />
            <Link href={signUp('customer')} className="btn btn-primary mt-8">
              {t('landing.hero.ctaPrimary')}
              <Icon name="arrowRight" size={18} className="btn-arrow" />
            </Link>
          </div>
        </Reveal>
        <Reveal className="scroll-mt-24 overflow-hidden rounded-2xl" as="article" delay={120}>
          <div id="drivers" className="bg-hero hero-circles relative h-full p-7 sm:p-9">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white text-brand-700">
              <Icon name="truck" size={26} />
            </span>
            <h2 className="mt-5 font-display text-2xl font-bold text-white sm:text-3xl">{t('landing.drivers.title')}</h2>
            <p className="mt-2 text-white/85">{t('landing.drivers.body')}</p>
            <PointList onBlue items={['p1', 'p2', 'p3', 'p4'].map((p) => t(`landing.drivers.${p}`))} />
            <Link href={signUp('driver')} className="btn btn-sun mt-8">
              {t('landing.drivers.cta')}
              <Icon name="arrowRight" size={18} className="btn-arrow" />
            </Link>
          </div>
        </Reveal>
      </section>

      {/* ── Trust ─────────────────────────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 sm:py-28">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-gradient font-display text-3xl font-bold sm:text-5xl">{t('landing.trust.title')}</h2>
        </Reveal>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ['verified', 'shield'],
              ['payments', 'card'],
              ['privacy', 'lock'],
              ['languages', 'globe'],
            ] as [string, IconName][]
          ).map(([k, icon], i) => (
            <Reveal key={k} delay={i * 90} className="card card-hover group p-6">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-600 transition duration-300 group-hover:rotate-6 group-hover:bg-brand-600 group-hover:text-white">
                <Icon name={icon} size={24} />
              </span>
              <h3 className="mt-5 font-display text-lg font-semibold text-ink">{t(`landing.trust.${k}.title`)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{t(`landing.trust.${k}.body`)}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── Final call to action ──────────────────────────────────────────── */}
      <section className="mx-auto w-full max-w-7xl px-5 pb-20 sm:px-8">
        <Reveal className="bg-hero-aqua hero-circles relative overflow-hidden rounded-[2rem] px-7 py-12 text-center shadow-lift sm:px-12 sm:py-16">
          <div className="mesh opacity-60" aria-hidden>
            <span />
            <span />
            <span />
          </div>
          <div className="hero-dots pointer-events-none absolute inset-0 opacity-30" aria-hidden />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="font-display text-3xl font-bold text-white sm:text-5xl">{t('landing.final.title')}</h2>
            <p className="mt-4 text-lg text-white/85">{t('landing.final.body')}</p>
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
      </section>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-6 px-5 py-8 sm:px-8">
          <div className="flex items-center gap-3">
            <BrandMark size={36} />
            <div>
              <p className="font-display font-bold text-ink">{t('app.name')}</p>
              <p className="text-sm text-muted">{t('app.tagline')}</p>
            </div>
          </div>
          <LanguageSwitcher current={lang} label={t('language.label')} variant="inline" />
          <div className="text-sm text-muted">
            <p>{t('landing.footer.rights')}</p>
            <p className="mt-1 text-xs">{t('welcome.devNotice')}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function PointList({ items, onBlue }: { items: string[]; onBlue?: boolean }) {
  return (
    <ul className="mt-6 grid gap-3">
      {items.map((p) => (
        <li key={p} className={`flex items-center gap-3 font-medium ${onBlue ? 'text-white' : 'text-ink-2'}`}>
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${onBlue ? 'bg-white/20 text-white' : 'bg-brand-50 text-brand-700'}`}>
            <Icon name="check" size={15} strokeWidth={3} />
          </span>
          {p}
        </li>
      ))}
    </ul>
  );
}

/** A phone outline around example app content. Purely illustrative: no real data. */
function Phone({ children, label }: { children: ReactNode; label: string }) {
  return (
    <figure
      aria-label={label}
      className="relative w-[15.5rem] rounded-[2.6rem] border-[7px] border-[#0f172a] bg-[#0f172a] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.55)] sm:w-[16.5rem]"
    >
      <span aria-hidden className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-[#0f172a]" />
      <div className="overflow-hidden rounded-[2.1rem] bg-canvas">{children}</div>
      <figcaption className="absolute -top-3 left-4 rounded-full bg-sun px-2.5 py-0.5 text-xs font-bold text-[#451a03]">{label}</figcaption>
    </figure>
  );
}

function HomePhone({ t }: { t: T }) {
  return (
    <Phone label={t('landing.mock.example')}>
      <div className="bg-hero relative px-4 pb-10 pt-9 text-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] text-white/75">{t('landing.mock.hello')}</p>
            <p className="font-display text-sm font-bold">{t('app.name')}</p>
          </div>
          <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15">
            <Icon name="bell" size={13} />
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-white/12 p-3 ring-1 ring-white/15">
          <p className="font-display text-[13px] font-bold leading-tight">{t('landing.mock.sendTitle')}</p>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sun text-[#451a03]">
            <Icon name="truck" size={20} />
          </span>
        </div>
        <svg aria-hidden viewBox="0 0 300 30" preserveAspectRatio="none" className="absolute inset-x-0 -bottom-px h-5 w-full text-canvas">
          <path d="M0 30V14C80 0 160 0 230 12s50 8 70 4v14z" fill="currentColor" />
        </svg>
      </div>
      <div className="-mt-1 px-3.5 pb-3">
        <div className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-[10px] text-muted">
          <Icon name="search" size={12} />
          {t('landing.mock.search')}
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {(
            [
              ['general_goods', 'box'],
              ['construction_materials', 'hammer'],
              ['agricultural_produce', 'sprout'],
              ['household_furniture', 'sofa'],
            ] as [string, IconName][]
          ).map(([k, icon]) => (
            <div key={k} className="flex flex-col items-center gap-1 rounded-xl bg-surface px-1 py-2 text-center shadow-soft">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-600">
                <Icon name={icon} size={14} />
              </span>
              <span className="line-clamp-2 text-[8px] font-semibold leading-tight text-ink">{t(`cargo.${k}`)}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-2xl bg-surface p-3 shadow-soft">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold text-muted">{t('landing.mock.booking')}</p>
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[9px] font-bold text-brand-600">{t('landing.mock.inTransit')}</span>
          </div>
          <p className="mt-1 font-display text-xs font-bold text-ink">{t('landing.mock.route')}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand-50">
            <div className="h-full w-2/3 rounded-full bg-brand-500" />
          </div>
          <p className="mt-1.5 text-[9px] text-muted">{t('landing.mock.updated')}</p>
        </div>
        <div className="mt-3 flex justify-around border-t border-line pt-2 text-muted">
          <Icon name="home" size={15} className="text-brand-600" />
          <Icon name="list" size={15} />
          <span className="-mt-4 grid h-8 w-8 place-items-center rounded-full bg-hero text-white">
            <Icon name="plus" size={15} />
          </span>
          <Icon name="help" size={15} />
          <Icon name="user" size={15} />
        </div>
      </div>
    </Phone>
  );
}

function TrackPhone({ t }: { t: T }) {
  const steps: [string, boolean][] = [
    [t('landing.mock.paid'), true],
    [t('landing.mock.collected'), true],
    [t('landing.mock.inTransit'), true],
    [t('landing.mock.delivered'), false],
  ];
  return (
    <Phone label={t('landing.mock.example')}>
      <div className="px-4 pb-4 pt-9">
        <p className="text-[10px] font-semibold text-muted">{t('landing.mock.tracking')}</p>
        <p className="font-display text-sm font-bold text-ink">{t('landing.mock.route')}</p>
        <div className="relative mt-3 h-28 overflow-hidden rounded-2xl bg-brand-50">
          <svg aria-hidden viewBox="0 0 220 110" className="absolute inset-0 h-full w-full">
            <path d="M0 80h220M0 40h220M60 0v110M150 0v110" stroke="currentColor" className="text-brand-100" strokeWidth="6" />
            <path d="M24 88C70 86 74 30 120 34s60 30 80-16" fill="none" stroke="currentColor" className="animate-dash text-brand-600" strokeWidth="3" strokeDasharray="5 6" strokeLinecap="round" />
            <circle cx="24" cy="88" r="5" className="fill-brand-700" />
            <circle cx="200" cy="18" r="6" className="fill-sun" />
          </svg>
          <span className="absolute left-[46%] top-[24%] grid h-7 w-7 place-items-center rounded-full bg-brand-600 text-white ring-4 ring-white">
            <Icon name="truck" size={13} />
          </span>
        </div>
        <ol className="mt-3 grid gap-2">
          {steps.map(([label, done], i) => (
            <li key={i} className="flex items-center gap-2 text-[10px] font-semibold">
              <span className={`grid h-4 w-4 place-items-center rounded-full ${done ? 'bg-brand-600 text-white' : 'border-2 border-line bg-surface'}`}>
                {done && <Icon name="check" size={9} strokeWidth={3.5} />}
              </span>
              <span className={done ? 'text-ink' : 'text-muted'}>{label}</span>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-hero px-3 py-2.5 text-white">
          <span className="text-[10px] text-white/80">{t('landing.mock.total')}</span>
          <span className="num text-xs font-bold">{t('landing.mock.amount')}</span>
        </div>
      </div>
    </Phone>
  );
}

/** Headline and features beside two phones showing real app screenshots (example data only). */
function Showcase({
  eyebrow,
  title,
  body,
  features,
  shots,
  note,
  reverse,
}: {
  eyebrow: string;
  title: string;
  body: string;
  features: { icon: IconName; text: string }[];
  shots: [{ src: string; alt: string }, { src: string; alt: string }];
  note?: string;
  reverse?: boolean;
}) {
  return (
    <div className={`grid items-center gap-12 py-10 lg:grid-cols-2 lg:gap-16 ${reverse ? 'lg:[&>*:first-child]:order-2' : ''}`}>
      <Reveal>
        <p className="text-sm font-bold uppercase tracking-widest text-brand-600">{eyebrow}</p>
        <h2 className="mt-2 font-display text-3xl font-bold leading-tight text-ink sm:text-4xl">{title}</h2>
        <p className="mt-4 text-lg text-muted">{body}</p>
        <ul className="mt-7 grid gap-3">
          {features.map((f, i) => (
            <Reveal as="li" key={i} delay={i * 80} className="group flex items-center gap-3.5 rounded-2xl border border-line bg-surface px-4 py-3 shadow-soft transition duration-300 hover:translate-x-1 hover:border-brand-500/50 hover:shadow-lift">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 transition duration-300 group-hover:bg-brand-600 group-hover:text-white">
                <Icon name={f.icon} size={19} />
              </span>
              <span className="font-medium text-ink-2">{f.text}</span>
            </Reveal>
          ))}
        </ul>
        {note && <p className="mt-5 text-xs text-muted">{note}</p>}
      </Reveal>
      <Reveal delay={120} className="relative flex justify-center">
        <div aria-hidden className="glow-aqua absolute -inset-6 sm:-inset-10" />
        <div aria-hidden className="bg-hero-aqua absolute inset-x-6 top-10 bottom-0 rounded-[3rem] opacity-95 sm:inset-x-14" />
        <div aria-hidden className="hero-dots absolute inset-x-6 top-10 bottom-0 rounded-[3rem] opacity-40 sm:inset-x-14" />
        <Tilt className="relative flex items-start gap-4 pb-8 sm:gap-6">
          <div className="scroll-float">
            <div className="animate-float">
              <ShotPhone {...shots[0]} />
            </div>
          </div>
          <div className="mt-12">
            <div className="animate-float-slow">
              <ShotPhone {...shots[1]} />
            </div>
          </div>
        </Tilt>
      </Reveal>
    </div>
  );
}

/** A CSS phone frame around a real screenshot. */
function ShotPhone({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="relative w-[9.5rem] rounded-[2rem] border-[6px] border-[#0f172a] bg-[#0f172a] shadow-[0_30px_70px_-25px_rgb(0_0_0/0.6)] sm:w-[14rem] sm:rounded-[2.4rem] sm:border-[7px]">
      <span aria-hidden className="absolute left-1/2 top-1.5 z-10 h-4 w-16 -translate-x-1/2 rounded-full bg-[#0f172a] sm:top-2 sm:h-5 sm:w-20" />
      {/* eslint-disable-next-line @next/next/no-img-element -- a static screenshot in public/; no optimiser needed */}
      <img src={src} alt={alt} loading="lazy" className="aspect-[9/19.5] w-full rounded-[1.6rem] bg-canvas object-cover object-top sm:rounded-[1.95rem]" />
    </div>
  );
}

/** Splits a headline into words that rise one after another (`from` continues the count). */
function Words({ text, from = 0, className = '', wordClassName = '' }: { text: string; from?: number; className?: string; wordClassName?: string }) {
  const words = text.split(' ');
  return (
    <span className={className}>
      {words.map((w, i) => (
        <span key={i}>
          <span className={`word ${wordClassName}`} style={{ '--w': from + i } as CSSProperties}>
            {w}
          </span>
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </span>
  );
}

/** One endless row of pills; the copy is hidden from screen readers. */
function Marquee({ items, reverse }: { items: { icon: IconName; text: string }[]; reverse?: boolean }) {
  const row = (hidden: boolean) =>
    items.map((it, i) => (
      <li key={`${hidden ? 'b' : 'a'}${i}`} aria-hidden={hidden || undefined} className={`${hidden ? 'dup ' : ''}flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink-2 shadow-soft`}>
        <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-50 text-brand-600">
          <Icon name={it.icon} size={15} />
        </span>
        {it.text}
      </li>
    ));
  return (
    <div className="marquee py-1">
      <ul className={`marquee-track ${reverse ? 'reverse' : ''}`}>
        {row(false)}
        {row(true)}
      </ul>
    </div>
  );
}
