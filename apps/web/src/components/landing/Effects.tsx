'use client';

// Small, cheap effects for the landing page. Each one does nothing with reduced motion (or on touch
// screens, where there is no cursor), and the content is complete without JavaScript.

import { useEffect, useRef, useState, type ReactNode } from 'react';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A container whose `.spot` cards follow the cursor with a soft glow and an aurora edge (globals.css).
 * One pointer listener for the whole group, at most one update per frame.
 */
export function Spotlight({ children, className = '', as: Tag = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'ul' | 'ol' }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let frame = 0;
    let last: PointerEvent | null = null;
    const paint = () => {
      frame = 0;
      const card = last?.target instanceof Element ? (last.target.closest('.spot') as HTMLElement | null) : null;
      if (!last || !card || !el.contains(card)) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${Math.round(last.clientX - box.left)}px`);
      card.style.setProperty('--my', `${Math.round(last.clientY - box.top)}px`);
    };
    const onMove = (event: PointerEvent) => {
      last = event;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    el.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      el.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- one ref for the three possible tags
    <Tag ref={ref as any} className={className}>
      {children}
    </Tag>
  );
}

/**
 * A number that counts up from zero as it scrolls into view. The page is rendered with the final
 * value (no JavaScript, reduced motion and screen readers all get it straight away); tabular digits
 * keep the width steady while it counts.
 */
export function CountOnView({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || !('IntersectionObserver' in window)) return;
    let frame = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        const began = performance.now();
        const tick = (now: number) => {
          const p = Math.min(1, (now - began) / 900);
          setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
          if (p < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      // Starts just before the number comes into view.
      { rootMargin: '0px 0px 15% 0px' },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);
  return (
    <span ref={ref} className="tabular-nums">
      {shown}
    </span>
  );
}

/**
 * Moves its content a little against the scroll (`speed` × distance from the screen's middle), on
 * wide screens only. The outer box is measured, the inner one moves, so the movement never feeds back.
 */
export function Parallax({ children, speed = 0.06, className = '' }: { children: ReactNode; speed?: number; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = outer.current;
    const moving = inner.current;
    if (!box || !moving || reducedMotion() || !window.matchMedia('(min-width: 768px)').matches || !('IntersectionObserver' in window)) return;
    let frame = 0;
    let visible = false;
    const paint = () => {
      frame = 0;
      const rect = box.getBoundingClientRect();
      const fromMiddle = rect.top + rect.height / 2 - window.innerHeight / 2;
      moving.style.setProperty('--shift', `${(-fromMiddle * speed).toFixed(1)}px`);
    };
    const schedule = () => {
      if (visible && !frame) frame = requestAnimationFrame(paint);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      schedule();
    });
    observer.observe(box);
    window.addEventListener('scroll', schedule, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      cancelAnimationFrame(frame);
    };
  }, [speed]);
  return (
    <div ref={outer} className={className}>
      <div ref={inner} className="parallax">
        {children}
      </div>
    </div>
  );
}
