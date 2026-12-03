import type { createTranslator, Language } from '@freight/shared';
import type { CSSProperties, ReactNode } from 'react';

import { Icon, type IconName } from '@/components/icons';

/** Server-side translator and language, passed down to every landing section. */
export type T = ReturnType<typeof createTranslator>;
export type SectionProps = { t: T; lang: Language };

/** A custom property for the stylesheet (stagger index, target number…). */
export const vars = (values: Record<string, string | number>) => values as CSSProperties;

/** The 1200 px content column. */
export function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[1200px] px-5 sm:px-8 ${className}`}>{children}</div>;
}

/**
 * Eyebrow pill, title and optional lead of a section. Each line rises into place as it scrolls into
 * view (`.sr`, a CSS scroll-driven animation where the browser has it; otherwise simply shown).
 */
export function SectionHead({
  eyebrow,
  title,
  lead,
  center = false,
  id,
  tone = 'default',
  className = '',
}: {
  eyebrow: string;
  title: string;
  lead?: string;
  center?: boolean;
  id?: string;
  tone?: 'default' | 'night';
  className?: string;
}) {
  const night = tone === 'night';
  return (
    <div className={`${center ? 'mx-auto max-w-3xl text-center' : 'max-w-2xl'} ${className}`}>
      <p className={`l-eyebrow sr ${night ? 'l-eyebrow-night' : ''}`}>
        <span aria-hidden className="l-eyebrow-dot" />
        {eyebrow}
      </p>
      <h2 id={id} className={`t-h2 l-h2 sr mt-5 ${night ? 'text-white' : 'text-ink'}`} style={vars({ '--sr': 1 })}>
        {title}
      </h2>
      {lead && (
        <p className={`t-lead sr mt-4 ${night ? 'text-white/70' : 'text-muted'} ${center ? 'mx-auto max-w-2xl' : ''}`} style={vars({ '--sr': 2 })}>
          {lead}
        </p>
      )}
    </div>
  );
}

/** The brand-tinted icon square used on cards. */
export function IconTile({ icon, size = 'md', tone = 'default' }: { icon: IconName; size?: 'sm' | 'md'; tone?: 'default' | 'night' }) {
  const box = size === 'sm' ? 'h-9 w-9 rounded-lg' : 'h-11 w-11 rounded-xl';
  const colours = tone === 'night' ? 'bg-white/10 text-white' : 'bg-brand-50 text-brand-600';
  return (
    <span className={`l-icon-tile grid shrink-0 place-items-center ${colours} ${box}`}>
      <Icon name={icon} size={size === 'sm' ? 18 : 21} />
    </span>
  );
}

/**
 * An amount whose digits roll into place like an odometer (transform only). The text stays the
 * translated string; screen readers get it whole, the rolling copy is decorative.
 */
export function Odometer({ text, className = '' }: { text: string; className?: string }) {
  let k = 0;
  return (
    <span className={`l-odo ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="l-odo-vis">
        {[...text].map((ch, i) =>
          /\d/.test(ch) ? (
            <span key={i} className="l-odo-digit" data-d={ch}>
              <span className="l-odo-strip l-loop" style={vars({ '--d': Number(ch), '--k': k++ })}>
                {DIGITS.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </span>
            </span>
          ) : (
            <span key={i}>{ch === ' ' ? ' ' : ch}</span>
          ),
        )}
      </span>
    </span>
  );
}
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
