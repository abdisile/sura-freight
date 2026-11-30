'use client';

// The landing page's two purposeful animations: the route drawn by scroll with the truck driving
// along it, and the "how it works" line that fills as you scroll. Both stay still with reduced motion.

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

// One road for every screen size: the SVG keeps its proportions and scales as a whole.
const ROAD = 'M 30 120 C 170 20, 260 20, 360 90 S 560 170, 680 90 S 880 10, 970 70';

/**
 * A dashed road that is drawn as you scroll, with a truck (the brand drawing) driving along it from
 * the pickup pin to the delivery pin. Animations off: the full road with the truck at the end.
 */
export function RouteLine({ labels }: { labels: [string, string] }) {
  const road = useRef<SVGPathElement>(null);
  const drawn = useRef<SVGPathElement>(null);
  const truck = useRef<SVGGElement>(null);
  const ref = useScrollProgress<SVGSVGElement>((p) => {
    const path = road.current;
    if (!path || !drawn.current || !truck.current) return;
    drawn.current.style.strokeDashoffset = String(1 - p);
    const at = path.getPointAtLength(path.getTotalLength() * p);
    truck.current.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`);
    truck.current.dataset.arrived = p >= 0.999 ? 'true' : 'false';
  });
  return (
    <svg ref={ref} viewBox="0 0 1000 180" className="route-line h-auto w-full overflow-visible" role="img" aria-label={`${labels[0]} → ${labels[1]}`}>
      <defs>
        <linearGradient id="road" x1="0" x2="1">
          <stop offset="0%" stopColor="#1640b8" />
          <stop offset="60%" stopColor="#1f5bf0" />
          <stop offset="100%" stopColor="#06b6d4" />
        </linearGradient>
      </defs>
      <path ref={road} d={ROAD} fill="none" stroke="var(--brand-100)" strokeWidth="14" strokeLinecap="round" />
      <path d={ROAD} fill="none" stroke="var(--brand-200)" strokeWidth="2" strokeLinecap="round" strokeDasharray="8 12" />
      <path ref={drawn} className="route-draw" d={ROAD} fill="none" stroke="url(#road)" strokeWidth="6" strokeLinecap="round" pathLength={1} />
      <path className="route-dash" d={ROAD} fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="10 14" />
      <g transform="translate(30 120)">
        <circle r="15" fill="#fff" stroke="var(--brand-600)" strokeWidth="4" />
        <circle r="5" fill="var(--brand-600)" />
      </g>
      <g transform="translate(970 70)">
        <circle className="route-pulse" r="15" fill="var(--sun)" opacity="0.35" />
        <circle r="15" fill="#fff" stroke="var(--sun)" strokeWidth="4" />
        <circle r="5" fill="var(--sun)" />
      </g>
      <g ref={truck} className="route-truck" transform="translate(30 120)">
        <circle r="26" fill="#06b6d4" opacity="0.18" />
        <circle r="22" fill="#fff" stroke="var(--brand-600)" strokeWidth="3" />
        <g transform="translate(-12 -12)">
          <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" fill="none" stroke="var(--brand-600)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="7" cy="17.5" r="1.8" fill="var(--brand-600)" />
          <circle cx="17" cy="17.5" r="1.8" fill="var(--brand-600)" />
        </g>
      </g>
    </svg>
  );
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
