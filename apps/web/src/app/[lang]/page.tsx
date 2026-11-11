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
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href={`/${lang}`} className="group flex items-center gap-2.5 font-display text-lg font-bold tracking-tight">
            <LogoMark />
            <span>{t('app.name')}</span>
          </Link>
          <nav className="hidden items-center gap-8 text-sm font-medium text-white/75 md:flex" aria-label={t('landing.nav.how')}>
            <a href="#how" className="link-underline hover:text-white">{t('landing.nav.how')}</a>
            <a href="#customers" className="link-underline hover:text-white">{t('landing.nav.customers')}</a>
            <a href="#drivers" className="link-underline hover:text-white">{t('landing.nav.drivers')}</a>
          </nav>
          <div className="flex items-center gap-4">
            <Link href={`/${lang}/sign-in`} className="link-underline text-sm font-semibold text-white/90 hover:text-white">
              {t('auth.signIn')}
            </Link>
            <Link
              href={signUp('customer')}
              className="hidden rounded-full bg-white px-4 py-2 text-sm font-bold text-navy transition duration-300 ease-out-expo hover:-translate-y-0.5 hover:bg-pink sm:inline-flex"
            >
              {t('landing.hero.ctaPrimary')}
            </Link>
          </div>
        </div>
      </StickyHeader>

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section
        className="relative overflow-hidden pt-20 text-white"
        style={{ background: 'linear-gradient(135deg, #3b1b5a 0%, #0f1b3d 42%, #0a1330 100%)' }}
      >
        <Aurora />
        <Stars />

        <div className="relative mx-auto w-full max-w-6xl px-4 pb-6 pt-12 text-center sm:px-6 sm:pt-20">
          <p
            className="mx-auto inline-flex animate-rise items-center gap-2 rounded-full border border-white/15 bg-white/5 py-1 pl-1 pr-3.5 text-xs font-medium text-white/85 backdrop-blur sm:text-sm"
            style={rise(0)}
          >
            <span className="relative grid h-6 w-6 place-items-center">
              <span className="absolute inset-1 animate-pulse-ring rounded-full bg-pink" aria-hidden />
              <span className="relative h-2.5 w-2.5 rounded-full bg-pink" aria-hidden />
            </span>
            {t('landing.hero.badge')}
          </p>

          <h1
            className="mx-auto mt-7 max-w-5xl animate-rise text-[2.6rem] font-extrabold leading-[1.02] tracking-[-0.035em] sm:text-7xl lg:text-[5.5rem]"
            style={rise(120)}
          >
            {t('landing.hero.title1')}{' '}
            <span className="text-sheen relative inline-block pb-1 font-serif font-normal italic tracking-[-0.02em]">
              {t('landing.hero.title2')}
              <Squiggle />
            </span>
          </h1>

          <p className="mx-auto mt-7 max-w-2xl animate-rise text-base leading-relaxed text-white/70 sm:text-lg" style={rise(260)}>
            {t('landing.hero.subtitle')}
          </p>

          <div className="mt-9 flex animate-rise flex-wrap items-center justify-center gap-3" style={rise(380)}>
            <Link href={signUp('customer')} className="btn btn-pink">
              {t('landing.hero.ctaPrimary')}
              <Arrow />
            </Link>
            <Link href={signUp('driver')} className="btn btn-ghost">{t('landing.hero.ctaSecondary')}</Link>
          </div>
          <p className="mt-5 animate-rise text-sm text-white/50" style={rise(480)}>{t('landing.hero.note')}</p>
        </div>

        <HeroVisual t={t} />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-[#0a1330]/80" />
      </section>

      {/* ── Marquee ──────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden border-y border-white/10 bg-white/[0.03] py-5" aria-hidden>
        <div className="flex w-max animate-marquee gap-10 pr-10 hover:[animation-play-state:paused]">
          {[...marquee, ...marquee].map((item, i) => (
            <span key={i} className="flex items-center gap-10 whitespace-nowrap font-display text-lg font-semibold text-white/70">
              {item}
              <span className="h-1.5 w-1.5 rounded-full bg-pink" />
            </span>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#0a1330] to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#0a1330] to-transparent" />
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
                    className="absolute left-0 top-0 h-0.5 w-10 bg-pink transition-[width] duration-700 ease-out-expo group-hover:w-full"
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
              <Link href={signUp('customer')} className="btn btn-pink">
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
      <span className="h-3 w-3 shrink-0 rounded-full bg-pink" aria-hidden />
      {children}
    </h2>
  );
}

function LogoMark() {
  return (
    <span
      aria-hidden
      className="grid h-9 w-9 place-items-center rounded-xl bg-pink text-navy transition-transform duration-500 ease-spring group-hover:rotate-[-8deg] group-hover:scale-110"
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

/** Hand-drawn underline that draws itself under the accent words. */
function Squiggle() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 300 14"
      preserveAspectRatio="none"
      className="absolute -bottom-2 left-0 h-3 w-full text-pink/70"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    >
      <path d="M3 9c40-8 70 6 110 0s70-8 110-1 50 3 74-2" pathLength="1" strokeDasharray="1" strokeDashoffset="1">
        <animate attributeName="stroke-dashoffset" from="1" to="0" dur="1.1s" begin="0.9s" fill="freeze" calcMode="spline" keySplines="0.22 1 0.36 1" keyTimes="0;1" />
      </path>
    </svg>
  );
}

/** Soft moving colour glows behind the hero. */
function Aurora() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -left-40 -top-40 h-[34rem] w-[34rem] animate-drift rounded-full bg-pink/25 blur-[120px]" />
      <div className="absolute -right-32 top-1/3 h-[30rem] w-[30rem] animate-drift rounded-full bg-[#4f6bff]/25 blur-[120px] [animation-delay:-6s] [animation-direction:alternate-reverse]" />
    </div>
  );
}

/** A few softly twinkling points of light. Positions are fixed so server and browser render the same. */
function Stars() {
  const stars = [
    [8, 22, 0], [17, 58, 1.2], [26, 12, 2.1], [34, 40, 0.6], [44, 8, 1.8], [57, 30, 0.3], [63, 14, 2.6],
    [72, 46, 1.1], [81, 10, 0.9], [88, 34, 2.2], [94, 20, 1.5], [12, 78, 2.8], [90, 66, 0.4], [50, 62, 1.9],
  ] as const;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {stars.map(([left, top, delay]) => (
        <span
          key={`${left}-${top}`}
          className="absolute h-1 w-1 animate-twinkle rounded-full bg-white"
          style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${delay}s` }}
        />
      ))}
    </div>
  );
}

function Check({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={`h-5 w-5 shrink-0 ${className}`} aria-hidden>
      <circle cx="10" cy="10" r="10" className="fill-current" />
      <path d="M6 10.5l2.5 2.5L14 7.5" fill="none" stroke="#0f1b3d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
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
  const pink = tone === 'navy';
  return (
    <GlassCard id={id} tone={pink ? 'pink' : 'default'} className="flex h-full scroll-mt-24 flex-col p-8 sm:p-11">
      <h2 className="text-4xl font-extrabold tracking-[-0.03em]">{title}</h2>
      <p className="mt-3 text-lg text-white/70">{body}</p>
      <ul className="mt-9 space-y-4">
        {points.map((point) => (
          <li key={point} className="flex items-start gap-3">
            <Check className="mt-0.5 text-pink" />
            <span className="font-semibold">{point}</span>
          </li>
        ))}
      </ul>
      <div className="mt-11">
        <Link href={cta.href} className={`btn ${pink ? 'btn-pink' : 'btn-white'}`}>
          {cta.label}
          <Arrow />
        </Link>
      </div>
    </GlassCard>
  );
}

/** Illustration of the customer tracking screen. Clearly labelled as an example: never shown as live data. */
function HeroVisual({ t }: { t: T }) {
  const steps = [
    { label: t('landing.mock.paid'), state: 'done' },
    { label: t('landing.mock.collected'), state: 'done' },
    { label: t('landing.mock.inTransit'), state: 'current' },
    { label: t('landing.mock.delivered'), state: 'todo' },
  ] as const;
  const routePath = 'M14 46 C 60 4, 96 60, 138 28 S 214 6, 246 30';

  return (
    <div className="relative mx-auto mt-8 flex w-full max-w-6xl justify-center px-4 sm:px-6">
      {/* floating chips (decorative) */}
      <div aria-hidden className="absolute left-4 top-28 hidden animate-float md:block lg:left-24">
        <div className="flex rotate-[-5deg] items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-bold text-navy shadow-2xl">
          <Check className="text-pink" />
          {t('landing.mock.paid')}
        </div>
      </div>
      <div aria-hidden className="absolute right-4 top-14 hidden animate-float-slow md:block lg:right-28">
        <div className="relative grid h-28 w-28 place-items-center">
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full animate-spin-slow text-white/40">
            <circle cx="50" cy="50" r="48" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 6" />
          </svg>
          <div className="grid h-24 w-24 rotate-[8deg] place-items-center rounded-full bg-pink p-3 text-center font-display text-sm font-extrabold leading-tight text-navy shadow-2xl">
            {t('landing.mock.inTransit')}
          </div>
        </div>
      </div>

      {/* phone */}
      <div className="relative w-[300px] animate-phone rounded-[2.75rem] border-[10px] border-[#1c2a55] bg-[#1c2a55] shadow-[0_40px_120px_-20px_rgb(255_61_139/0.35)] sm:w-[330px]">
        <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-black/60" aria-hidden />
        <div className="overflow-hidden rounded-[2rem] bg-[#0b1433] px-5 pb-16 pt-10 text-left text-white">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">{t('landing.mock.booking')}</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white/80">
              {t('landing.mock.example')}
            </span>
          </div>
          <p className="mt-1 font-mono text-sm font-semibold">FE-2611-00042-K</p>
          <p className="mt-3 font-display text-xl font-extrabold leading-snug tracking-tight">{t('landing.mock.route')}</p>

          {/* animated route: dashed road with a marker travelling along it */}
          <div className="relative mt-4 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06] p-4 text-white">
            <svg viewBox="0 0 260 60" className="h-14 w-full" aria-hidden>
              <path d={routePath} fill="none" stroke="rgb(255 255 255 / 0.25)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="2 6" className="animate-dash" />
              <circle cx="14" cy="46" r="5" fill="#fff" />
              <circle cx="246" cy="30" r="5" fill="none" stroke="#fff" strokeWidth="2.5" />
              <g>
                <circle r="10" fill="#ff3d8b" opacity="0.3">
                  <animate attributeName="r" values="7;14;7" dur="1.8s" repeatCount="indefinite" />
                </circle>
                <circle r="5.5" fill="#ff3d8b" stroke="#fff" strokeWidth="2" />
                <animateMotion dur="7s" repeatCount="indefinite" path={routePath} keyPoints="0;0.78;0.78;0" keyTimes="0;0.7;0.9;1" calcMode="spline" keySplines="0.4 0 0.2 1;0 0 1 1;0.4 0 0.2 1" />
              </g>
            </svg>
            <div className="mt-2 flex items-end justify-between">
              <div>
                <p className="text-xs text-white/60">{t('landing.mock.total')}</p>
                <p className="font-display text-2xl font-extrabold tracking-tight">{t('landing.mock.amount')}</p>
              </div>
              <span className="rounded-full bg-pink px-2.5 py-1 text-xs font-extrabold text-navy">{t('landing.mock.inTransit')}</span>
            </div>
          </div>

          <ol className="mt-5 space-y-3">
            {steps.map((step) => (
              <li key={step.label} className="flex items-center gap-3 text-sm">
                {step.state === 'done' && <Check className="text-white" />}
                {step.state === 'current' && (
                  <span className="relative grid h-5 w-5 place-items-center" aria-hidden>
                    <span className="absolute h-3 w-3 animate-pulse-ring rounded-full bg-pink" />
                    <span className="relative h-2.5 w-2.5 rounded-full bg-pink" />
                  </span>
                )}
                {step.state === 'todo' && <span className="h-5 w-5 rounded-full border-2 border-white/25" aria-hidden />}
                <span className={step.state === 'todo' ? 'text-muted' : 'font-bold'}>{step.label}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-xs text-muted">{t('landing.mock.updated')}</p>
        </div>
      </div>
    </div>
  );
}
