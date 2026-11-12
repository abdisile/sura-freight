import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { GlassCard } from '@/components/GlassCard';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Reveal } from '@/components/Reveal';
import { StickyHeader } from '@/components/StickyHeader';
import { getLanguage, getT } from '@/lib/i18n';

type T = Awaited<ReturnType<typeof getT>>;

/** Staggered entrance for hero elements. */
const rise = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

export default async function LandingPage() {
  const [lang, t] = await Promise.all([getLanguage(), getT()]);
  const signUp = (role: 'customer' | 'driver') => `/${lang}/sign-up?role=${role}`;

  const heroFeatures = [
    { label: t('landing.how.s1.title'), icon: 'M4 12l16-8-6 16-3-7-7-1z' },
    { label: t('landing.how.s2.title'), icon: 'M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM16 11l2 2 4-4' },
    { label: t('landing.how.s3.title'), icon: 'M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8zM7.5 7.5h.01' },
    { label: t('landing.how.s4.title'), icon: 'M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z' },
    { label: t('landing.trust.languages.title'), icon: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z' },
  ];

  const marquee = [
    t('landing.customers.p1'),
    t('landing.trust.verified.title'),
    t('landing.customers.p2'),
    t('landing.trust.payments.title'),
    t('landing.drivers.p3'),
    t('landing.trust.privacy.title'),
    t('landing.customers.p4'),
    t('landing.trust.languages.title'),
  ];

  return (
    <div className="theme-night flex flex-1 flex-col overflow-x-clip">
      <StickyHeader>
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href={`/${lang}`} className="group flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight">
            <LogoMark />
            <span>{t('app.name')}</span>
          </Link>
          <nav
            className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/[0.07] p-1 text-sm font-medium text-white/80 backdrop-blur-md md:flex"
            aria-label={t('landing.nav.how')}
          >
            <a href="#how" className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-white transition-colors duration-300 hover:bg-white/20">
              <span className="h-1.5 w-1.5 rounded-full bg-coral" aria-hidden />
              {t('landing.nav.how')}
            </a>
            <a href="#customers" className="rounded-full px-4 py-1.5 transition-colors duration-300 hover:bg-white/10 hover:text-white">{t('landing.nav.customers')}</a>
            <a href="#drivers" className="rounded-full px-4 py-1.5 transition-colors duration-300 hover:bg-white/10 hover:text-white">{t('landing.nav.drivers')}</a>
          </nav>
          <div className="flex items-center gap-3">
            <div className="hidden lg:block">
              <LanguageSwitcher current={lang} label={t('language.label')} tone="onNavy" />
            </div>
            <Link
              href={`/${lang}/sign-in`}
              className="rounded-full border border-white/15 bg-white/[0.07] px-4 py-2 text-sm font-semibold text-white backdrop-blur-md transition duration-300 ease-out-expo hover:-translate-y-0.5 hover:bg-white hover:text-navy"
            >
              {t('auth.signIn')}
            </Link>
          </div>
        </div>
      </StickyHeader>

      {/* ── Hero: navy field, coral light rising from the bottom centre ───── */}
      <section className="relative flex min-h-[min(100svh,60rem)] flex-col overflow-hidden bg-navy text-white">
        <HeroGlow />

        <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col px-5 pt-24 sm:px-8">
          <div className="hidden md:absolute md:right-5 md:top-24 md:block lg:right-8">
            <BookingPanel t={t} />
          </div>

          <div className="mt-auto grid items-end gap-10 pb-9 pt-16 lg:grid-cols-[1.7fr_1fr]">
            <div>
              <h1
                className="max-w-[52rem] animate-rise text-[2.7rem] font-medium leading-[0.98] tracking-[-0.045em] sm:text-6xl lg:text-[4.1rem]"
                style={rise(150)}
              >
                {t('landing.hero.title1')} {t('landing.hero.title2')}
              </h1>
              <p className="mt-6 max-w-md animate-rise text-sm leading-relaxed text-white/75 sm:text-base" style={rise(320)}>
                {t('landing.hero.subtitle')}
              </p>
            </div>
            <div className="flex animate-rise flex-wrap items-center gap-x-7 gap-y-4 lg:justify-end" style={rise(460)}>
              <Link href={signUp('customer')} className="btn btn-coral">
                {t('landing.hero.ctaPrimary')}
                <Arrow />
              </Link>
              <Link href={signUp('driver')} className="link-underline group inline-flex items-center gap-2 text-sm font-semibold text-white">
                {t('landing.hero.ctaSecondary')}
                <Arrow />
              </Link>
            </div>
          </div>

          <ul className="grid animate-rise grid-cols-2 gap-x-6 border-t border-white/15 sm:grid-cols-3 lg:grid-cols-5" style={rise(600)}>
            {heroFeatures.map((feature, i) => (
              <li key={feature.label} className={`relative pb-7 pt-4 text-[0.8rem] leading-snug ${i === 0 ? 'text-coral' : 'text-white/75'}`}>
                {i === 0 && <span className="absolute -top-px left-0 h-px w-full bg-coral" aria-hidden />}
                <svg viewBox="0 0 24 24" className="mb-2 h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={feature.icon} />
                </svg>
                <span className="block max-w-[11rem]">{feature.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Marquee ──────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden border-y border-white/10 bg-white/[0.03] py-5" aria-hidden>
        <div className="flex w-max animate-marquee gap-10 pr-10 hover:[animation-play-state:paused]">
          {[...marquee, ...marquee].map((item, i) => (
            <span key={i} className="flex items-center gap-10 whitespace-nowrap font-display text-lg font-semibold text-white/70">
              {item}
              <span className="h-1.5 w-1.5 rounded-full bg-coral" />
            </span>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#0e1830] to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#0e1830] to-transparent" />
      </div>

      {/* ── How it works ─────────────────────────────────────────────────── */}
      <section id="how" className="scroll-mt-24 px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionTitle>{t('landing.how.title')}</SectionTitle>
          </Reveal>
          <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {(['s1', 's2', 's3', 's4'] as const).map((step, i) => (
              <Reveal as="li" key={step} delay={i * 110}>
                <GlassCard className="group h-full p-7">
                  <span
                    className="text-sheen inline-block font-serif text-6xl italic transition-transform duration-500 ease-spring group-hover:-translate-y-1 group-hover:rotate-[-6deg]"
                    aria-hidden
                  >
                    0{i + 1}
                  </span>
                  <h3 className="mt-5 text-xl font-bold tracking-tight">{t(`landing.how.${step}.title`)}</h3>
                  <p className="mt-2.5 text-[0.95rem] leading-relaxed text-muted">{t(`landing.how.${step}.body`)}</p>
                </GlassCard>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Customers & drivers ──────────────────────────────────────────── */}
      <section className="px-4 py-24 sm:px-6">
        <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-2">
          <Reveal>
            <AudienceCard
              id="customers"
              tone="light"
              title={t('landing.customers.title')}
              body={t('landing.customers.body')}
              points={(['p1', 'p2', 'p3', 'p4'] as const).map((p) => t(`landing.customers.${p}`))}
              cta={{ href: signUp('customer'), label: t('landing.hero.ctaPrimary') }}
            />
          </Reveal>
          <Reveal delay={140}>
            <AudienceCard
              id="drivers"
              tone="navy"
              title={t('landing.drivers.title')}
              body={t('landing.drivers.body')}
              points={(['p1', 'p2', 'p3', 'p4'] as const).map((p) => t(`landing.drivers.${p}`))}
              cta={{ href: signUp('driver'), label: t('landing.drivers.cta') }}
            />
          </Reveal>
        </div>
      </section>

      {/* ── Trust ────────────────────────────────────────────────────────── */}
      <section className="px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <SectionTitle>{t('landing.trust.title')}</SectionTitle>
          </Reveal>
          <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {(['verified', 'payments', 'privacy', 'languages'] as const).map((item, i) => (
              <Reveal key={item} delay={i * 100}>
                <div className="group relative pt-6">
                  <span className="absolute inset-x-0 top-0 h-px bg-white/15" aria-hidden />
                  <span
                    className="absolute left-0 top-0 h-0.5 w-10 bg-coral transition-[width] duration-700 ease-out-expo group-hover:w-full"
                    aria-hidden
                  />
                  <h3 className="text-xl font-bold tracking-tight">{t(`landing.trust.${item}.title`)}</h3>
                  <p className="mt-2.5 text-[0.95rem] leading-relaxed text-muted">{t(`landing.trust.${item}.body`)}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── Final call to action ─────────────────────────────────────────── */}
      <section className="px-4 pb-24 sm:px-6">
        <Reveal>
          <div className="ring-glow mx-auto max-w-6xl">
            <div className="ring-inner relative overflow-hidden px-6 py-16 text-center text-white sm:px-12 sm:py-24">
            <h2 className="relative mx-auto max-w-3xl text-4xl font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-6xl">
              {t('landing.final.title')}
            </h2>
            <p className="relative mx-auto mt-5 max-w-xl text-lg text-white/70">{t('landing.final.body')}</p>
            <div className="relative mt-9 flex flex-wrap justify-center gap-3">
              <Link href={signUp('customer')} className="btn btn-coral">
                {t('landing.hero.ctaPrimary')}
                <Arrow />
              </Link>
              <Link href={signUp('driver')} className="btn btn-ghost">{t('landing.hero.ctaSecondary')}</Link>
            </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="mt-auto border-t border-white/10 bg-black/20 px-4 py-10 text-white sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5 font-display font-bold">
              <LogoMark />
              {t('landing.footer.rights')}
            </div>
            <p className="mt-2 text-xs text-white/50">{t('welcome.devNotice')}</p>
          </div>
          <LanguageSwitcher current={lang} label={t('language.label')} tone="onNavy" />
        </div>
      </footer>
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-4 text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">
      <span className="h-3 w-3 shrink-0 rounded-full bg-coral" aria-hidden />
      {children}
    </h2>
  );
}

function LogoMark() {
  return (
    <span
      aria-hidden
      className="grid h-9 w-9 place-items-center rounded-xl bg-coral text-navy transition-transform duration-500 ease-spring group-hover:rotate-[-8deg] group-hover:scale-110"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
        <circle cx="7" cy="17.5" r="1.8" fill="currentColor" stroke="none" />
        <circle cx="17" cy="17.5" r="1.8" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 20 20" className="btn-arrow h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 10h12M11 5l5 5-5 5" />
    </svg>
  );
}

/**
 * Hero background: a soft coral light that drifts up from the bottom centre toward the middle,
 * seen through fine vertical "fluted glass" lines. Pure CSS (see .hero-* in globals.css).
 */
function HeroGlow() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="hero-haze" />
      <div className="hero-glow" />
      <div className="hero-glow-core" />
      <div className="hero-ribs" />
      <div className="hero-vignette" />
    </div>
  );
}

function Check({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={`h-5 w-5 shrink-0 ${className}`} aria-hidden>
      <circle cx="10" cy="10" r="10" className="fill-current" />
      <path d="M6 10.5l2.5 2.5L14 7.5" fill="none" stroke="#14213d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AudienceCard({
  id,
  tone,
  title,
  body,
  points,
  cta,
}: {
  id: string;
  tone: 'light' | 'navy';
  title: string;
  body: string;
  points: string[];
  cta: { href: string; label: string };
}) {
  const coral = tone === 'navy';
  return (
    <GlassCard id={id} tone={coral ? 'coral' : 'default'} className="flex h-full scroll-mt-24 flex-col p-8 sm:p-11">
      <h2 className="text-4xl font-extrabold tracking-[-0.03em]">{title}</h2>
      <p className="mt-3 text-lg text-white/70">{body}</p>
      <ul className="mt-9 space-y-4">
        {points.map((point) => (
          <li key={point} className="flex items-start gap-3">
            <Check className="mt-0.5 text-coral" />
            <span className="font-semibold">{point}</span>
          </li>
        ))}
      </ul>
      <div className="mt-11">
        <Link href={cta.href} className={`btn ${coral ? 'btn-coral' : 'btn-white'}`}>
          {cta.label}
          <Arrow />
        </Link>
      </div>
    </GlassCard>
  );
}

/** Glass example-booking panel in the hero. Clearly labelled as an example: never shown as live data. */
function BookingPanel({ t }: { t: T }) {
  const steps = [
    { label: t('landing.mock.paid'), done: true },
    { label: t('landing.mock.collected'), done: true },
    { label: t('landing.mock.inTransit'), done: false, current: true },
    { label: t('landing.mock.delivered'), done: false },
  ];
  return (
    <div className="w-[21rem] animate-rise" style={rise(700)}>
      <div className="animate-float-slow rounded-3xl border border-white/15 bg-white/[0.08] p-3 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.6)] backdrop-blur-xl">
        <div className="flex items-center justify-between px-2 pb-2.5 pt-1 text-xs text-white/75">
          <span className="flex items-center gap-1.5">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            {t('landing.mock.route')}
          </span>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">{t('landing.mock.example')}</span>
        </div>

        <div className="rounded-2xl bg-navy/60 p-4">
          <div className="flex items-center justify-between text-[11px] text-white/60">
            <span>{t('landing.mock.booking')}</span>
            <span className="font-mono">FE-2611-00042-K</span>
          </div>
          <div className="mt-2 flex items-end justify-between">
            <div>
              <p className="text-[11px] text-white/60">{t('landing.mock.total')}</p>
              <p className="font-display text-2xl font-semibold tracking-tight">{t('landing.mock.amount')}</p>
            </div>
            <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold">
              <span className="relative grid h-2 w-2 place-items-center">
                <span className="absolute h-2 w-2 animate-pulse-ring rounded-full bg-coral" />
                <span className="relative h-2 w-2 rounded-full bg-coral" />
              </span>
              {t('landing.mock.inTransit')}
            </span>
          </div>
        </div>

        <ol className="mt-2 grid grid-cols-2 gap-2">
          {steps.map((step) => (
            <li
              key={step.label}
              className={`flex items-center gap-2 rounded-2xl px-3 py-2.5 text-[11px] font-medium ${
                step.current ? 'bg-coral text-navy' : 'bg-navy/60 text-white/80'
              }`}
            >
              {step.done ? (
                <Check className="!h-4 !w-4 text-white" />
              ) : (
                <span className={`h-3.5 w-3.5 shrink-0 rounded-full border-2 ${step.current ? 'border-navy' : 'border-white/30'}`} aria-hidden />
              )}
              {step.label}
            </li>
          ))}
        </ol>

        <p className="mt-2.5 px-2 pb-1 text-[11px] text-white/55">{t('landing.mock.updated')}</p>
      </div>
    </div>
  );
}
