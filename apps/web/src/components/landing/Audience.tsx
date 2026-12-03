import Link from 'next/link';

import { Icon } from '@/components/icons';

import { InView } from './InView';
import { Container, IconTile, SectionHead, vars, type SectionProps, type T } from './ui';

/**
 * Customers and drivers, side by side: a white card and a solid dark card, each with a small moving
 * example on top (the booking tracker filling up to "On the way"; an open job whose bidding clock
 * ticks down, CSS only) and what they get, with their own call to action.
 */
export function Audience({ t, lang }: SectionProps) {
  const signUp = (role: 'customer' | 'driver') => `/${lang}/sign-up?role=${role}`;
  return (
    <InView as="section" className="l-section">
      <Container>
        <SectionHead eyebrow={t('landing.audience.eyebrow')} title={t('landing.audience.title')} />
        <div className="mt-12 grid gap-5 sm:mt-14 lg:grid-cols-2">
          <article id="customers" className="l-aud sr scroll-mt-28">
            <div aria-hidden className="l-aud-visual">
              <BookingExample t={t} />
            </div>
            <div className="flex flex-1 flex-col p-7 sm:p-9">
              <IconTile icon="package" />
              <h3 className="mt-5 font-display text-2xl font-bold tracking-tight text-ink">{t('landing.customers.title')}</h3>
              <p className="mt-2 text-muted">{t('landing.customers.body')}</p>
              <Points items={['p1', 'p2', 'p3', 'p4'].map((p) => t(`landing.customers.${p}`))} />
              <Link href={signUp('customer')} className="btn btn-primary mt-8 self-start">
                {t('landing.hero.ctaPrimary')}
                <Icon name="arrowRight" size={18} className="btn-arrow" />
              </Link>
            </div>
          </article>

          <article id="drivers" className="l-aud l-aud-night sr scroll-mt-28" style={vars({ '--sr': 1 })}>
            <div aria-hidden className="l-aud-visual">
              <JobExample t={t} />
            </div>
            <div className="flex flex-1 flex-col p-7 sm:p-9">
              <IconTile icon="truck" tone="night" />
              <h3 className="mt-5 font-display text-2xl font-bold tracking-tight text-white">{t('landing.drivers.title')}</h3>
              <p className="mt-2 text-white/70">{t('landing.drivers.body')}</p>
              <Points night items={['p1', 'p2', 'p3', 'p4'].map((p) => t(`landing.drivers.${p}`))} />
              <Link href={signUp('driver')} className="btn btn-light mt-8 self-start">
                {t('landing.drivers.cta')}
                <Icon name="arrowRight" size={18} className="btn-arrow" />
              </Link>
            </div>
          </article>
        </div>
      </Container>
    </InView>
  );
}

function Points({ items, night = false }: { items: string[]; night?: boolean }) {
  return (
    <ul className="mt-6 grid gap-3">
      {items.map((p) => (
        <li key={p} className={`flex items-start gap-3 ${night ? 'text-white/85' : 'text-ink-2'}`}>
          <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${night ? 'bg-white/10 text-white' : 'bg-brand-50 text-brand-600'}`}>
            <Icon name="check" size={12} strokeWidth={3} />
          </span>
          {p}
        </li>
      ))}
    </ul>
  );
}

/** A booking on its way: the milestone line fills up to "On the way", whose dot pulses. */
function BookingExample({ t }: { t: T }) {
  const milestones = ['booked', 'paid', 'onTheWay', 'delivered'] as const;
  return (
    <div className="l-mini-card w-full max-w-[24rem]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11.5px] font-medium text-muted">{t('landing.mock.booking')}</p>
          <p className="mt-0.5 truncate font-display text-[15px] font-semibold text-ink">{t('landing.mock.route')}</p>
        </div>
        <span className="l-example static">{t('landing.mock.example')}</span>
      </div>
      <div className="l-track4 mt-5">
        <span className="l-track4-line" />
        <span className="l-track4-fill l-loop" />
        <ol className="relative grid grid-cols-4">
          {milestones.map((m, i) => (
            <li key={m} className="flex min-w-0 flex-col items-center text-center">
              <span className={`l-track4-dot l-loop ${i === 2 ? 'is-current' : ''} ${i < 2 ? 'is-done' : ''}`} style={vars({ '--i': i })}>
                {i < 2 && <Icon name="check" size={11} strokeWidth={3.2} />}
              </span>
              <span className={`mt-2 w-full truncate text-[11px] font-medium ${i < 3 ? 'text-ink-2' : 'text-muted'}`}>{t(`web.booking.milestones.${m}`)}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
        <span className="text-[12.5px] text-muted">{t('landing.mock.total')}</span>
        <span className="font-display text-[15px] font-bold text-ink">{t('landing.mock.amount')}</span>
      </div>
    </div>
  );
}

/** An open job (towns only), its bidding clock ticking down, and a private bid. */
function JobExample({ t }: { t: T }) {
  return (
    <div className="l-mini-card l-mini-night w-full max-w-[24rem]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-[15px] font-semibold text-white">{t('landing.mock.route')}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-white/65">
            <Icon name="truck" size={13} />
            {t('vehicleCategory.medium_truck')}
          </p>
        </div>
        <span className="l-example l-example-night static">{t('landing.mock.example')}</span>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-white/[0.06] px-3 py-2.5">
        <span className="flex min-w-0 items-center gap-2 text-[12px] text-white/75">
          <Icon name="clock" size={14} className="shrink-0 text-sun" />
          <span className="truncate">{t('landing.drivers.closesIn')}</span>
        </span>
        <Countdown />
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-white/15 px-3 py-2.5">
        <span className="text-[12px] text-white/75">{t('landing.drivers.yourBid')}</span>
        <span className="flex items-center gap-1.5 text-[12px] font-semibold text-white">
          <Icon name="lock" size={13} />
          {t('landing.features.price.bid')}
        </span>
      </div>
    </div>
  );
}

/** hh:mm:ss counting down with CSS only: each changing digit is a strip moved in whole steps. */
function Countdown() {
  const strip = (cls: string) => (
    <span className="l-cd-digit">
      <span className={`l-cd-strip l-loop ${cls}`}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </span>
    </span>
  );
  return (
    <span className="l-cd num">
      02:1{strip('l-cd-m')}:{strip('l-cd-st')}
      {strip('l-cd-s')}
    </span>
  );
}
