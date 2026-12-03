import { Icon, type IconName } from '@/components/icons';

import { HowItWorks } from './HowItWorks';
import { InView } from './InView';
import { Container, IconTile, SectionHead, vars, type SectionProps } from './ui';

const CUSTOMER: [string, IconName][] = [
  ['s1', 'pin'],
  ['s2', 'users'],
  ['s3', 'card'],
  ['s4', 'route'],
];
const DRIVER: [string, IconName][] = [
  ['d1', 'shield'],
  ['d2', 'lock'],
  ['d3', 'wallet'],
  ['d4', 'checkCircle'],
];

/**
 * How it works, for customers and for drivers. Each list is four steps on a track: the steps rise in
 * one after another, the track fills, and a small truck drives from step to step while the current
 * step is highlighted (a 12 s CSS cycle, 3 s per step; on phones the highlight only). It pauses off
 * screen; with reduced motion every step is simply shown.
 */
export function How({ t }: SectionProps) {
  const steps = (list: [string, IconName][], prefix: string) => (
    <div className="l-steps">
      <div aria-hidden className="l-steps-track">
        <span className="l-steps-fill l-loop" />
        <span className="l-steps-mover l-loop">
          <span className="l-steps-truck">
            <Icon name="truck" size={16} />
          </span>
        </span>
      </div>
      <ol className="l-steps-list">
      {list.map(([key, icon], i) => (
        <li key={key} className="l-step" style={vars({ '--i': i })}>
          <span className="l-step-node l-loop num">{String(i + 1).padStart(2, '0')}</span>
          <div className="l-step-card l-loop">
            <IconTile icon={icon} size="sm" />
            <h3 className="t-h3 mt-4 text-ink">{t(`${prefix}.${key}.title`)}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`${prefix}.${key}.body`)}</p>
          </div>
        </li>
      ))}
      </ol>
    </div>
  );

  return (
    <InView as="section" id="how" className="l-section scroll-mt-24 border-y border-line bg-wash">
      <Container>
        <SectionHead center eyebrow={t('landing.how.title')} title={t('landing.how.heading')} lead={t('landing.how.subtitle')} />
        <div className="sr mt-10" style={vars({ '--sr': 3 })}>
          <HowItWorks
            label={t('landing.how.title')}
            tabs={[
              { key: 'customers', label: t('landing.customers.title'), icon: 'package' },
              { key: 'drivers', label: t('landing.drivers.title'), icon: 'truck' },
            ]}
            panels={[steps(CUSTOMER, 'landing.how'), steps(DRIVER, 'landing.how.driver')]}
          />
        </div>
      </Container>
    </InView>
  );
}
