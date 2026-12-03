import { LANGUAGES } from '@freight/shared';
import Link from 'next/link';
import { Fragment } from 'react';

import { Icon } from '@/components/icons';

import { HeroMap } from './HeroMap';
import { InView } from './InView';
import { Container, vars, type SectionProps } from './ui';

// Product facts, not statistics: the three languages, the goods types customers can book and the
// vehicle sizes drivers register (database seed: cargo_categories with allowed = true;
// vehicle_categories without "other"), and the four steps of a booking.
export const CARGO = [
  ['general_goods', 'box'],
  ['agricultural_produce', 'sprout'],
  ['construction_materials', 'hammer'],
  ['household_furniture', 'sofa'],
  ['packaged_food_drinks', 'package'],
  ['electronics', 'cpu'],
  ['machinery_parts', 'settings'],
] as const;
export const VEHICLES = ['small_van', 'medium_truck', 'lorry'] as const;
const FACTS: [number, string][] = [
  [LANGUAGES.length, 'languages'],
  [CARGO.length, 'cargo'],
  [VEHICLES.length, 'vehicles'],
  [4, 'steps'],
];

/**
 * The hero: a badge, the headline rising in word by word (the last word gets a hand-drawn amber
 * underline), the promise, the two calls to action and the product facts counting up; the route map
 * beside it. Everything here starts from the first paint with CSS only, so nothing waits for
 * JavaScript, and with reduced motion it is simply shown.
 */
export function Hero({ t, lang }: SectionProps) {
  const first = t('landing.hero.title1').split(/\s+/);
  const second = t('landing.hero.title2').split(/\s+/);
  const signUp = (role: 'customer' | 'driver') => `/${lang}/sign-up?role=${role}`;

  return (
    <InView as="section" className="l-hero relative pb-16 pt-28 sm:pb-24 sm:pt-36 lg:pb-28 lg:pt-40">
      <Container className="grid items-center gap-x-12 gap-y-14 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
        <div>
          <p className="l-badge l-in" style={vars({ '--in': 0 })}>
            <span aria-hidden className="l-badge-dot" />
            {t('landing.hero.badge')}
          </p>

          <h1 className="l-display mt-6 text-ink">
            {first.map((word, i) => (
              <Fragment key={`a${i}`}>
                {i > 0 && ' '}
                <Word index={i}>{word}</Word>
              </Fragment>
            ))}{' '}
            <span className="text-brand-600">
              {second.map((word, i) => (
                <Fragment key={`b${i}`}>
                  {i > 0 && ' '}
                  <Word index={first.length + i} underline={i === second.length - 1}>
                    {word}
                  </Word>
                </Fragment>
              ))}
            </span>
          </h1>

          <p className="t-lead l-in mt-6 max-w-xl text-muted" style={vars({ '--in': 4 })}>
            {t('landing.hero.subtitle')}
          </p>

          <div className="l-in mt-9 flex flex-wrap gap-3" style={vars({ '--in': 5 })}>
            <Link href={signUp('customer')} className="btn btn-sun btn-lg max-sm:flex-1">
              {t('landing.hero.ctaPrimary')}
              <Icon name="arrowRight" size={18} className="btn-arrow" />
            </Link>
            <Link href={signUp('driver')} className="btn btn-outline btn-lg max-sm:flex-1">
              <Icon name="truck" size={18} />
              {t('landing.hero.ctaSecondary')}
            </Link>
          </div>

          <div className="l-in mt-12 border-t border-line pt-7" style={vars({ '--in': 6 })}>
            <h2 className="sr-only">{t('landing.facts.title')}</h2>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
              {FACTS.map(([value, key], i) => (
                <li key={key} className="min-w-0">
                  <p className="num text-[2rem] font-bold leading-none tracking-tight text-ink">
                    <span className="sr-only">{value}</span>
                    <span aria-hidden className="l-count" style={vars({ '--to': value, '--i': i })} />
                  </p>
                  <p className="mt-2 text-[13px] leading-snug text-muted">{t(`landing.facts.${key}`)}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="l-in" style={vars({ '--in': 2 })}>
          <HeroMap />
        </div>
      </Container>
    </InView>
  );
}

/** One headline word that rises out of its own clip; the last one is underlined by hand. */
function Word({ index, underline = false, children }: { index: number; underline?: boolean; children: string }) {
  return (
    <span className="hw" style={vars({ '--w': index })}>
      <span className="hw-clip">
        <span className="hw-in">{children}</span>
      </span>
      {underline && (
        <svg aria-hidden className="hw-line" viewBox="0 0 200 14" preserveAspectRatio="none">
          <path d="M3 10.5C40 4.5 92 3 197 7.5" pathLength={1} fill="none" strokeWidth="5" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}
