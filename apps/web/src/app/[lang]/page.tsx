import Link from 'next/link';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { getLanguage, getT } from '@/lib/i18n';

type T = Awaited<ReturnType<typeof getT>>;

// Pink buttons use navy text: white on #FF3D8B is below WCAG AA contrast for normal-size text.
const pinkButton =
  'inline-flex items-center justify-center rounded-full bg-pink px-6 py-3 text-base font-semibold text-navy transition hover:brightness-105 active:scale-[0.98]';
const ghostButton =
  'inline-flex items-center justify-center rounded-full border border-white/30 px-6 py-3 text-base font-semibold text-white transition hover:border-white hover:bg-white/5';

export default async function LandingPage() {
  const [lang, t] = await Promise.all([getLanguage(), getT()]);
  const signUp = (role: 'customer' | 'driver') => `/${lang}/sign-up?role=${role}`;

  return (
    <div className="theme-fixed flex flex-1 flex-col overflow-x-clip bg-white text-navy">
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-navy text-white">
        <GridBackdrop />
        <header className="relative mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <Link href={`/${lang}`} className="flex items-center gap-2 font-semibold tracking-tight">
            <LogoMark />
            <span>{t('app.name')}</span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-white/75 md:flex" aria-label={t('landing.nav.how')}>
            <a href="#how" className="hover:text-white">{t('landing.nav.how')}</a>
            <a href="#customers" className="hover:text-white">{t('landing.nav.customers')}</a>
            <a href="#drivers" className="hover:text-white">{t('landing.nav.drivers')}</a>
          </nav>
          <div className="flex items-center gap-4">
            <Link href={`/${lang}/sign-in`} className="text-sm font-medium text-white/85 hover:text-white">
              {t('auth.signIn')}
            </Link>
            <Link
              href={signUp('customer')}
              className="hidden rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy transition hover:bg-pink sm:inline-flex"
            >
              {t('landing.hero.ctaPrimary')}
            </Link>
          </div>
        </header>

        <div className="relative mx-auto w-full max-w-6xl px-4 pb-6 pt-10 text-center sm:px-6 sm:pt-16">
          <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 py-1 pl-1 pr-3 text-xs text-white/85 sm:text-sm">
            <span className="rounded-full bg-pink px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-navy">ET</span>
            {t('landing.hero.badge')}
          </p>
          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
            {t('landing.hero.title1')}{' '}
            <span className="font-serif text-[1.08em] font-normal italic tracking-normal">{t('landing.hero.title2')}</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base text-white/75 sm:text-lg">{t('landing.hero.subtitle')}</p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href={signUp('customer')} className={pinkButton}>{t('landing.hero.ctaPrimary')}</Link>
            <Link href={signUp('driver')} className={ghostButton}>{t('landing.hero.ctaSecondary')}</Link>
          </div>
          <p className="mt-4 text-sm text-white/55">{t('landing.hero.note')}</p>
        </div>

        <HeroVisual t={t} />
      </section>

      {/* ── How it works ─────────────────────────────────────────────────── */}
      <section id="how" className="scroll-mt-6 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{t('landing.how.title')}</h2>
          <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {(['s1', 's2', 's3', 's4'] as const).map((step, i) => (
              <li key={step} className="rounded-3xl border border-line bg-white p-6">
                <span className="font-serif text-4xl italic text-pink" aria-hidden>
                  0{i + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold">{t(`landing.how.${step}.title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t(`landing.how.${step}.body`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Customers & drivers ──────────────────────────────────────────── */}
      <section className="bg-mist px-4 py-20 sm:px-6">
        <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-2">
          <AudienceCard
            id="customers"
            tone="light"
            title={t('landing.customers.title')}
            body={t('landing.customers.body')}
            points={(['p1', 'p2', 'p3', 'p4'] as const).map((p) => t(`landing.customers.${p}`))}
            cta={{ href: signUp('customer'), label: t('landing.hero.ctaPrimary') }}
          />
          <AudienceCard
            id="drivers"
            tone="navy"
            title={t('landing.drivers.title')}
            body={t('landing.drivers.body')}
            points={(['p1', 'p2', 'p3', 'p4'] as const).map((p) => t(`landing.drivers.${p}`))}
            cta={{ href: signUp('driver'), label: t('landing.drivers.cta') }}
          />
        </div>
      </section>

      {/* ── Trust ────────────────────────────────────────────────────────── */}
      <section className="px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{t('landing.trust.title')}</h2>
          <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {(['verified', 'payments', 'privacy', 'languages'] as const).map((item) => (
              <div key={item} className="border-t-2 border-navy pt-5">
                <h3 className="text-lg font-semibold">{t(`landing.trust.${item}.title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t(`landing.trust.${item}.body`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Final call to action ─────────────────────────────────────────── */}
      <section className="px-4 pb-20 sm:px-6">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-navy px-6 py-14 text-center text-white sm:px-12">
          <GridBackdrop />
          <h2 className="relative text-3xl font-bold tracking-tight sm:text-5xl">{t('landing.final.title')}</h2>
          <p className="relative mx-auto mt-4 max-w-xl text-white/75">{t('landing.final.body')}</p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <Link href={signUp('customer')} className={pinkButton}>{t('landing.hero.ctaPrimary')}</Link>
            <Link href={signUp('driver')} className={ghostButton}>{t('landing.hero.ctaSecondary')}</Link>
          </div>
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="mt-auto bg-navy px-4 py-10 text-white sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 font-semibold">
              <LogoMark />
              {t('landing.footer.rights')}
            </div>
            <p className="mt-2 text-xs text-white/55">{t('welcome.devNotice')}</p>
          </div>
          <LanguageSwitcher current={lang} label={t('language.label')} tone="onNavy" />
        </div>
      </footer>
    </div>
  );
}

function LogoMark() {
  return (
    <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-pink text-navy">
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
        <circle cx="7" cy="17.5" r="1.8" fill="currentColor" stroke="none" />
        <circle cx="17" cy="17.5" r="1.8" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}

function GridBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 opacity-[0.07]"
      style={{
        backgroundImage:
          'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
        backgroundSize: '56px 56px',
        maskImage: 'radial-gradient(ellipse at 50% 30%, #000 30%, transparent 75%)',
      }}
    />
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
  const navy = tone === 'navy';
  return (
    <article
      id={id}
      className={`scroll-mt-6 flex flex-col rounded-[2rem] p-8 sm:p-10 ${navy ? 'bg-navy text-white' : 'border border-line bg-white'}`}
    >
      <h2 className="text-3xl font-bold tracking-tight">{title}</h2>
      <p className={`mt-3 ${navy ? 'text-white/75' : 'text-muted'}`}>{body}</p>
      <ul className="mt-8 space-y-4">
        {points.map((point) => (
          <li key={point} className="flex items-start gap-3">
            <Check className="text-pink" />
            <span className="font-medium">{point}</span>
          </li>
        ))}
      </ul>
      <div className="mt-10">
        <Link
          href={cta.href}
          className={
            navy
              ? pinkButton
              : 'inline-flex items-center justify-center rounded-full bg-navy px-6 py-3 font-semibold text-white transition hover:bg-navy-soft'
          }
        >
          {cta.label}
        </Link>
      </div>
    </article>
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

  return (
    <div className="relative mx-auto mt-6 flex w-full max-w-6xl justify-center px-4 sm:px-6">
      {/* floating chips (decorative) */}
      <div aria-hidden className="absolute left-4 top-24 hidden rotate-[-4deg] items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-navy shadow-xl md:flex lg:left-24">
        <Check className="text-pink" />
        {t('landing.mock.paid')}
      </div>
      <div aria-hidden className="absolute right-4 top-12 hidden h-28 w-28 rotate-[8deg] place-items-center rounded-full bg-pink p-3 text-center text-sm font-bold leading-tight text-navy shadow-xl md:grid lg:right-28">
        {t('landing.mock.inTransit')}
      </div>

      {/* phone */}
      <div className="relative w-[300px] translate-y-10 rounded-[2.75rem] border-[10px] border-navy-soft bg-navy-soft shadow-2xl sm:w-[320px]">
        <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-navy" aria-hidden />
        <div className="overflow-hidden rounded-[2rem] bg-white px-5 pb-16 pt-10 text-left text-navy">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted">{t('landing.mock.booking')}</span>
            <span className="rounded-full bg-mist px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
              {t('landing.mock.example')}
            </span>
          </div>
          <p className="mt-1 font-mono text-sm font-semibold">FE-2611-00042-K</p>
          <p className="mt-3 text-lg font-bold leading-snug">{t('landing.mock.route')}</p>

          <div className="mt-4 rounded-2xl bg-navy p-4 text-white">
            <p className="text-xs text-white/60">{t('landing.mock.total')}</p>
            <div className="mt-1 flex items-end justify-between">
              <p className="text-2xl font-bold tracking-tight">{t('landing.mock.amount')}</p>
              <span className="rounded-full bg-pink px-2.5 py-1 text-xs font-bold text-navy">{t('landing.mock.inTransit')}</span>
            </div>
          </div>

          <ol className="mt-5 space-y-3">
            {steps.map((step) => (
              <li key={step.label} className="flex items-center gap-3 text-sm">
                {step.state === 'done' && <Check className="text-navy [&_path]:stroke-white" />}
                {step.state === 'current' && (
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-pink-soft" aria-hidden>
                    <span className="h-2.5 w-2.5 rounded-full bg-pink" />
                  </span>
                )}
                {step.state === 'todo' && <span className="h-5 w-5 rounded-full border-2 border-line" aria-hidden />}
                <span className={step.state === 'todo' ? 'text-muted' : 'font-semibold'}>{step.label}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-xs text-muted">{t('landing.mock.updated')}</p>
        </div>
      </div>
    </div>
  );
}
