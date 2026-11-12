'use client';

import type { CSSProperties, PointerEvent, ReactNode } from 'react';

/**
 * Dark glass card with a soft light that follows the cursor (styles: .glass in globals.css).
 * Touch devices and reduced-motion users simply get the static card.
 */
export function GlassCard({
  children,
  className = '',
  id,
  tone = 'default',
}: {
  children: ReactNode;
  className?: string;
  id?: string;
  tone?: 'default' | 'coral';
}) {
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`);
  }

  return (
    <div
      id={id}
      onPointerMove={onPointerMove}
      className={`glass ${tone === 'coral' ? 'glass-coral' : ''} ${className}`}
      style={{ '--mx': '50%', '--my': '0px' } as CSSProperties}
    >
      {children}
    </div>
  );
}
