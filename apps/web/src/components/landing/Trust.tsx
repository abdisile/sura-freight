import type { ReactNode } from 'react';

import { InView } from './InView';
import { Container, SectionHead, type SectionProps } from './ui';

/**
 * Trust and safety on a solid dark band: four promises, each with an icon that acts it out every few
 * seconds while the band is on screen (the shield's tick is drawn, the payment circle closes, the
 * padlock snaps shut, the globe turns). Still and complete with reduced motion.
 */
export function Trust({ t }: SectionProps) {
  const items: [string, ReactNode][] = [
    ['verified', <ShieldIcon key="s" />],
    ['payments', <PaymentIcon key="p" />],
    ['privacy', <LockIcon key="l" />],
    ['languages', <GlobeIcon key="g" />],
  ];
  return (
    <InView as="section" id="trust" className="l-section l-night scroll-mt-24">
      <Container>
        <SectionHead tone="night" eyebrow={t('landing.trust.eyebrow')} title={t('landing.trust.title')} lead={t('landing.trust.lead')} />
        <ul className="l-trust-grid mt-12 grid overflow-hidden rounded-3xl sm:mt-14 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(([key, icon]) => (
            <li key={key} className="l-trust-item sr p-7 sm:p-8">
              <span aria-hidden className="l-trust-icon">
                {icon}
              </span>
              <h3 className="t-h3 mt-6 text-white">{t(`landing.trust.${key}.title`)}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-white/70">{t(`landing.trust.${key}.body`)}</p>
            </li>
          ))}
        </ul>
      </Container>
    </InView>
  );
}

const svg = { viewBox: '0 0 32 32', width: 30, height: 30, fill: 'none', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function ShieldIcon() {
  return (
    <svg {...svg}>
      <path d="M16 28.5s10-4.8 10-12.6V7.2L16 3.5 6 7.2v8.7c0 7.8 10 12.6 10 12.6z" stroke="currentColor" />
      <path className="l-ti-draw l-loop" d="M11.5 16.2l3.2 3.2 6.2-6.6" pathLength={1} stroke="var(--sun)" strokeWidth="2.4" />
    </svg>
  );
}

function PaymentIcon() {
  return (
    <svg {...svg}>
      <circle className="l-ti-ring l-loop" cx="16" cy="16" r="12" pathLength={1} stroke="currentColor" transform="rotate(-90 16 16)" />
      <path className="l-ti-draw l-loop" d="M11 16.5l3.4 3.4 6.8-7.2" pathLength={1} stroke="var(--sun)" strokeWidth="2.4" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg {...svg}>
      <path className="l-ti-shackle l-loop" d="M10.5 14V10a5.5 5.5 0 0 1 11 0v4" stroke="currentColor" />
      <rect x="7" y="14" width="18" height="14" rx="3" stroke="currentColor" />
      <path d="M16 19.5v3.2" stroke="var(--sun)" strokeWidth="2.4" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg {...svg}>
      <circle cx="16" cy="16" r="12" stroke="currentColor" />
      <path d="M4 16h24" stroke="currentColor" />
      <ellipse className="l-ti-spin l-loop" cx="16" cy="16" rx="5.5" ry="12" stroke="var(--sun)" strokeWidth="2.2" />
    </svg>
  );
}
