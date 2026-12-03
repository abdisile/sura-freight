import { Icon, type IconName } from '@/components/icons';

import { CARGO, VEHICLES } from './Hero';
import { InView } from './InView';
import type { SectionProps } from './ui';

type Chip = { key: string; label: string; icon: IconName };

/**
 * Two slow ticker rows under the hero: what we move (the seven goods types and three vehicle sizes)
 * and what every booking gets. Each row is its list twice, sliding by exactly one copy, so the loop
 * is seamless (transform only). The copy is hidden from screen readers. Hovering pauses it; it stops
 * off screen; with reduced motion it is one still, wrapped list.
 */
export function Marquee({ t }: SectionProps) {
  const goods: Chip[] = [
    ...CARGO.map(([key, icon]) => ({ key, label: t(`cargo.${key}`), icon: icon as IconName })),
    ...VEHICLES.map((key) => ({ key, label: t(`vehicleCategory.${key}`), icon: 'truck' as IconName })),
  ];
  const promises: Chip[] = [
    { key: 'price', label: t('landing.features.price.title'), icon: 'card' },
    { key: 'verified', label: t('landing.trust.verified.title'), icon: 'shield' },
    { key: 'payments', label: t('landing.trust.payments.title'), icon: 'checkCircle' },
    { key: 'privacy', label: t('landing.trust.privacy.title'), icon: 'lock' },
    { key: 'bank', label: t('landing.features.pay.bank'), icon: 'wallet' },
    { key: 'mobile', label: t('landing.features.pay.mobile'), icon: 'phone' },
    { key: 'languages', label: t('landing.trust.languages.title'), icon: 'globe' },
  ];

  return (
    <InView as="section" aria-labelledby="what-we-move" className="l-band border-y border-line bg-wash py-8 sm:py-10">
      <div className="mx-auto mb-6 max-w-[1200px] px-5 text-center sm:px-8">
        <h2 id="what-we-move" className="text-sm font-semibold text-ink">
          {t('landing.categories.title')}
        </h2>
        <p className="mx-auto mt-1 max-w-xl text-sm text-muted">{t('landing.categories.body')}</p>
      </div>
      <div className="grid gap-3">
        <Row chips={goods} />
        <Row chips={promises} reverse quiet />
      </div>
    </InView>
  );
}

function Row({ chips, reverse = false, quiet = false }: { chips: Chip[]; reverse?: boolean; quiet?: boolean }) {
  const list = (copy: boolean) => (
    <ul className="l-marquee-track l-loop" aria-hidden={copy || undefined} data-copy={copy || undefined}>
      {chips.map((chip) => (
        <li key={chip.key} className={`l-chip ${quiet ? 'l-chip-quiet' : ''}`}>
          <Icon name={chip.icon} size={16} className={quiet ? 'text-success' : 'text-brand-600'} />
          {chip.label}
        </li>
      ))}
    </ul>
  );
  return (
    <div className="l-marquee" data-reverse={reverse || undefined}>
      {list(false)}
      {list(true)}
    </div>
  );
}
