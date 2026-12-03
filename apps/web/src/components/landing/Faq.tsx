import Link from 'next/link';

import { Icon } from '@/components/icons';

import { Container, SectionHead, vars, type SectionProps } from './ui';

const FAQ = ['pay', 'price', 'address', 'phone', 'goods', 'tracking', 'drivers', 'languages'] as const;

/**
 * Questions and answers: native <details> (keyboard and screen readers for free, no JavaScript). The
 * answer's height opens smoothly where the browser can animate to "auto" (::details-content with
 * interpolate-size); elsewhere it simply opens. The plus turns into a cross.
 */
export function Faq({ t, lang }: SectionProps) {
  return (
    <section id="faq" className="l-section scroll-mt-20 border-t border-line">
      <Container className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="self-start lg:sticky lg:top-28">
          <SectionHead eyebrow={t('landing.faq.eyebrow')} title={t('landing.faq.title')} lead={t('landing.faq.lead')} />
          <Link href={`/${lang}/sign-up?role=customer`} className="btn btn-outline sr mt-8" style={vars({ '--sr': 3 })}>
            {t('landing.hero.ctaPrimary')}
            <Icon name="arrowRight" size={18} className="btn-arrow" />
          </Link>
        </div>
        <div className="grid gap-3">
          {FAQ.map((k) => (
            <details key={k} name="faq" className="l-faq sr group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-display text-[16.5px] font-semibold text-ink sm:px-6 sm:py-5 [&::-webkit-details-marker]:hidden">
                {t(`landing.faq.items.${k}.q`)}
                <span aria-hidden className="l-faq-icon grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-ink-2">
                  <Icon name="plus" size={15} strokeWidth={2.25} />
                </span>
              </summary>
              <div className="px-5 pb-5 pr-12 sm:px-6 sm:pb-6 sm:pr-16">
                <p className="text-[15px] leading-relaxed text-muted">{t(`landing.faq.items.${k}.a`)}</p>
              </div>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}
