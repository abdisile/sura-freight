'use client';

// The "how it works" line that fills as you scroll past the steps. Stays full with reduced motion.

import { useEffect, useRef, type ReactNode } from 'react';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * 0 → 1 as the element travels up through the viewport (from 85% to 30% of the screen height).
 * Calls `onProgress` on scroll, at most once per frame. Animations off: always 1.
 */
function useScrollProgress<T extends Element>(onProgress: (p: number, el: T) => void) {
  const ref = useRef<T | null>(null);
  const callback = useRef(onProgress);
  useEffect(() => {
    callback.current = onProgress;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion()) return callback.current(1, el);
    let frame = 0;
    const paint = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      const vh = window.innerHeight;
      callback.current(Math.max(0, Math.min(1, (vh * 0.85 - box.top) / (vh * 0.55 + box.height * 0.3))), el);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    schedule();
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, []);
  return ref;
}

/** A line behind the "how it works" steps that fills as you scroll; each step lights up when reached. */
export function StepTrack({ count, children }: { count: number; children: ReactNode }) {
  const ref = useScrollProgress<HTMLDivElement>((p, el) => {
    el.style.setProperty('--fill', p.toFixed(3));
    el.querySelectorAll<HTMLElement>('[data-step]').forEach((step) => {
      step.dataset.reached = p >= Number(step.dataset.step) / count ? 'true' : 'false';
    });
  });
  return (
    <div ref={ref} className="step-track relative">
      <span aria-hidden className="step-track-line" />
      {children}
    </div>
  );
}
