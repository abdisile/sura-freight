import { createTranslator, LANGUAGE_NAMES, LANGUAGES } from '@freight/shared';
import type { ReactNode } from 'react';

import { BrandMark, Icon, type IconName } from '@/components/icons';

import { InView } from './InView';
import { Container, IconTile, Odometer, SectionHead, vars, type SectionProps, type T } from './ui';

/**
 * The feature grid ("bento"): six cards of two widths, each with a small moving picture made of
 * interface pieces. The pictures loop slowly while the grid is on screen and are decorative (hidden
 * from screen readers; the card text says it all). Every loop starts and ends on its finished state,
 * which is also what reduced motion shows. Amounts and times are marked "Example".
 */
export function Features({ t, lang }: SectionProps) {
  return (
    <InView as="section" id="features" className="l-section scroll-mt-24">
      <Container>
        <SectionHead eyebrow={t('landing.features.eyebrow')} title={t('landing.features.title')} lead={t('landing.features.lead')} />
        <ul className="mt-12 grid gap-4 sm:mt-14 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
          <Card wide icon="card" title={t('landing.features.price.title')} body={t('landing.features.price.body')}>
            <PriceVisual t={t} />
          </Card>
          <Card icon="shield" title={t('landing.features.verified.title')} body={t('landing.features.verified.body')}>
            <VerifyVisual t={t} />
          </Card>
          <Card icon="wallet" title={t('landing.features.pay.title')} body={t('landing.features.pay.body')}>
            <PayVisual t={t} />
          </Card>
          <Card wide icon="route" title={t('landing.features.track.title')} body={t('landing.features.track.body')}>
            <TrackVisual t={t} />
          </Card>
          <Card wide icon="lock" title={t('landing.features.privacy.title')} body={t('landing.features.privacy.body')}>
            <PrivacyVisual t={t} />
          </Card>
          <Card icon="globe" className="md:col-span-2 lg:col-span-1" title={t('landing.features.languages.title')} body={t('landing.features.languages.body')}>
            <LanguageVisual lang={lang} />
          </Card>
        </ul>
      </Container>
    </InView>
  );
}

function Card({
  wide = false,
  icon,
  title,
  body,
  className = '',
  children,
}: {
  wide?: boolean;
  icon: IconName;
  title: string;
  body: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <li className={`sr ${wide ? 'md:col-span-2' : ''} ${className}`}>
      <div className="l-card flex flex-col">
        <div aria-hidden className="l-card-visual">
          {children}
        </div>
        <div className="flex flex-1 flex-col p-6 sm:p-7">
          <div className="flex items-center gap-3">
            <IconTile icon={icon} size="sm" />
            <h3 className="t-h3 text-ink">{title}</h3>
          </div>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">{body}</p>
        </div>
      </div>
    </li>
  );
}

function Example({ t }: { t: T }) {
  return <span className="l-example">{t('landing.mock.example')}</span>;
}

/** Private bids slide in, then one total price rolls into place. */
function PriceVisual({ t }: { t: T }) {
  return (
    <div className="l-v l-v-price">
      <ul className="grid w-full max-w-[15rem] gap-2">
        {[0, 1, 2].map((i) => (
          <li key={i} className="l-bid l-loop" style={vars({ '--i': i })}>
            <span className="grid h-6 w-6 place-items-center rounded-md bg-brand-50 text-brand-600">
              <Icon name="truck" size={13} />
            </span>
            <span className="min-w-0 truncate">{t('landing.features.price.bid')}</span>
            <span className="ml-auto flex items-center gap-1 text-muted">
              <Icon name="lock" size={12} />
              <span className="tracking-[0.18em]">•••••</span>
            </span>
          </li>
        ))}
      </ul>
      <span className="l-v-arrow">
        <Icon name="arrowRight" size={16} />
      </span>
      <div className="l-quote l-loop">
        <p className="text-xs font-medium text-white/80">{t('landing.features.price.yours')}</p>
        <p className="mt-1.5 font-display text-[1.375rem] font-bold leading-none tracking-tight">
          <Odometer text={t('landing.mock.amount')} />
        </p>
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11.5px] font-semibold">
          <Icon name="check" size={12} strokeWidth={3} />
          {t('landing.features.price.one')}
        </p>
      </div>
      <Example t={t} />
    </div>
  );
}

/** A driver's papers are ticked one by one, then the "Approved driver" badge pops in. */
function VerifyVisual({ t }: { t: T }) {
  return (
    <div className="l-v l-v-verify">
      <div className="l-mini-card w-full max-w-[16rem]">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-50 text-brand-600">
            <Icon name="user" size={19} />
          </span>
          <span className="grid flex-1 gap-1.5">
            <span className="h-2 w-24 rounded-full bg-line" />
            <span className="h-2 w-16 rounded-full bg-line" />
          </span>
        </div>
        <ul className="mt-4 grid gap-2.5">
          {(['licence', 'vehicle', 'documents'] as const).map((key, i) => (
            <li key={key} className="flex items-center gap-2.5 text-[13px] font-medium text-ink-2">
              <span className="l-tick-box l-loop" style={vars({ '--i': i })}>
                <svg viewBox="0 0 24 24" width="13" height="13">
                  <path className="l-tick l-loop" style={vars({ '--i': i })} d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              {t(`landing.features.verified.${key}`)}
            </li>
          ))}
        </ul>
        <span className="l-approved l-loop">
          <Icon name="shield" size={13} />
          {t('web.home.approvedDriver')}
        </span>
      </div>
    </div>
  );
}

/** Bank transfer or mobile money, then the check is drawn: payment verified by a person. */
function PayVisual({ t }: { t: T }) {
  return (
    <div className="l-v l-v-pay">
      <div className="l-mini-card w-full max-w-[16rem]">
        <div className="l-switch relative grid grid-cols-2 rounded-full bg-wash p-1 text-center text-[12px] font-semibold">
          <span className="l-switch-thumb l-loop" />
          <span className="relative z-10 truncate px-2 py-1.5">{t('landing.features.pay.bank')}</span>
          <span className="relative z-10 truncate px-2 py-1.5">{t('landing.features.pay.mobile')}</span>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <svg viewBox="0 0 48 48" width="44" height="44" className="shrink-0">
            <circle cx="24" cy="24" r="20" className="l-pay-ring l-loop" pathLength={1} fill="none" strokeWidth="3.5" strokeLinecap="round" transform="rotate(-90 24 24)" />
            <path d="M15.5 24.5l6 6 11-12" className="l-pay-tick l-loop" pathLength={1} fill="none" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold text-ink">{t('landing.hero.cards.verified.title')}</span>
            <span className="block text-[12px] text-muted">{t('landing.hero.cards.verified.body')}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

/** A truck travels from pickup to delivery; the last position carries its time. */
function TrackVisual({ t }: { t: T }) {
  const milestones = ['booked', 'paid', 'onTheWay', 'delivered'] as const;
  return (
    <div className="l-v l-v-track">
      <div className="w-full max-w-[30rem]">
        <div className="flex items-center justify-between gap-3 text-[12.5px] font-semibold text-ink-2">
          <span className="flex items-center gap-1.5">
            <Icon name="pin" size={15} className="text-brand-600" />
            {t('landing.route.from')}
          </span>
          <span className="flex items-center gap-1.5">
            {t('landing.route.to')}
            <Icon name="pin" size={15} className="text-sun" />
          </span>
        </div>
        <div className="l-road mt-3">
          <span className="l-road-line" />
          <span className="l-road-mover l-loop">
            <span className="l-road-truck">
              <Icon name="truck" size={15} />
            </span>
          </span>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="l-pill">
            <span className="l-pill-dot l-loop" />
            {t('landing.mock.updated')}
          </span>
          <span className="l-pill l-pill-blue">{t('landing.mock.inTransit')}</span>
        </div>
        <ol className="mt-5 grid grid-cols-4 gap-1.5">
          {milestones.map((m, i) => (
            <li key={m} className="min-w-0">
              <span className={`block h-1.5 rounded-full ${i < 3 ? 'bg-brand-600' : 'bg-line'}`} />
              <span className={`mt-1.5 block truncate text-[11px] font-medium ${i < 3 ? 'text-ink-2' : 'text-muted'}`}>{t(`web.booking.milestones.${m}`)}</span>
            </li>
          ))}
        </ol>
      </div>
      <Example t={t} />
    </div>
  );
}

/** Customer and driver talk through our team; their numbers stay hidden; a notice pops up without names. */
function PrivacyVisual({ t }: { t: T }) {
  const party = (role: 'customer' | 'driver', icon: IconName) => (
    <div className="l-party">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-brand-600">
        <Icon name={icon} size={20} />
      </span>
      <span className="mt-2 block text-[12.5px] font-semibold text-ink">{t(`role.${role}`)}</span>
      <span className="mt-0.5 flex items-center gap-1 text-[11.5px] text-muted">
        <Icon name="lock" size={11} />
        <span className="tracking-[0.12em]">+251 ••• •••</span>
      </span>
    </div>
  );
  return (
    <div className="l-v l-v-privacy">
      <div className="l-toast l-loop">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
          <Icon name="bell" size={14} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[12.5px] font-semibold text-ink">{t('landing.hero.cards.selected.title')}</span>
          <span className="block truncate text-[11.5px] text-muted">{t('landing.hero.cards.selected.body')}</span>
        </span>
      </div>
      <div className="flex w-full max-w-[30rem] items-start justify-between gap-2">
        {party('customer', 'user')}
        <div className="l-relay">
          <span className="l-relay-line" />
          <span className="l-packet l-loop" />
          <span className="l-packet l-packet-back l-loop" />
          <span className="l-relay-hub">
            <BrandMark size={34} />
            <span className="mt-2 block whitespace-nowrap text-[11.5px] font-semibold text-ink-2">{t('landing.features.privacy.team')}</span>
          </span>
        </div>
        {party('driver', 'truck')}
      </div>
    </div>
  );
}

/** The main button in each of the three languages, in turn (the page's own language first). */
function LanguageVisual({ lang }: { lang: SectionProps['lang'] }) {
  const order = [lang, ...LANGUAGES.filter((code) => code !== lang)];
  const reel = [...order, order[0]];
  return (
    <div className="l-v l-v-lang">
      <div className="w-full max-w-[16rem]">
        <div className="l-reel-window">
          <ul className="l-reel l-loop">
            {reel.map((code, i) => (
              <li key={`${code}${i}`} lang={code} className="l-reel-item">
                <span className="l-reel-code">{code.toUpperCase()}</span>
                <span className="l-reel-btn">
                  {createTranslator(code)('landing.hero.ctaPrimary')}
                  <Icon name="arrowRight" size={14} />
                </span>
              </li>
            ))}
          </ul>
        </div>
        <ul className="mt-4 flex flex-wrap justify-center gap-1.5">
          {LANGUAGES.map((code) => (
            <li key={code} lang={code} className={`rounded-full border px-2.5 py-1 text-[12px] font-medium ${code === lang ? 'border-brand-600 text-brand-600' : 'border-line text-ink-2'}`}>
              {LANGUAGE_NAMES[code]}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
