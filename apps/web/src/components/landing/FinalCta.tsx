import Link from 'next/link';

import { BrandMark, Icon } from '@/components/icons';

import { InView } from './InView';
import { Container, type SectionProps } from './ui';

/**
 * The closing call to action: one solid blue panel. Behind the words, thin white rings turn slowly
 * and a truck drives along a dashed road at the bottom (transform only; still with reduced motion,
 * stopped off screen).
 */
export function FinalCta({ t, lang }: SectionProps) {
  const signUp = (role: 'customer' | 'driver') => `/${lang}/sign-up?role=${role}`;
  return (
    <section className="pb-20 pt-4 sm:pb-28">
      <Container>
        <InView className="l-cta sr relative overflow-hidden rounded-[2rem] px-6 pb-24 pt-16 text-center sm:px-12 sm:pb-28 sm:pt-20">
          <span aria-hidden className="l-cta-ring l-cta-ring-1 l-loop" />
          <span aria-hidden className="l-cta-ring l-cta-ring-2 l-loop" />
          <div aria-hidden className="l-cta-road">
            <span className="l-cta-road-line" />
            <span className="l-cta-mover l-loop">
              <span className="l-cta-truck">
                <Icon name="truck" size={18} />
              </span>
            </span>
          </div>

          <div className="relative mx-auto max-w-2xl">
            <BrandMark size={48} variant="onBlue" className="mx-auto" />
            <h2 className="l-cta-title mt-7 text-white">{t('landing.final.title')}</h2>
            <p className="t-lead mt-4 text-white/85">{t('landing.final.body')}</p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Link href={signUp('customer')} className="btn btn-sun btn-lg">
                {t('landing.hero.ctaPrimary')}
                <Icon name="arrowRight" size={18} className="btn-arrow" />
              </Link>
              <Link href={signUp('driver')} className="btn btn-on-blue btn-lg">
                <Icon name="truck" size={18} />
                {t('landing.hero.ctaSecondary')}
              </Link>
            </div>
          </div>
        </InView>
      </Container>
    </section>
  );
}
