'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs `onVisible` once, the first time the element scrolls into view. */
function useOnVisible<T extends Element>(onVisible: () => void) {
  const ref = useRef<T | null>(null);
  const callback = useRef(onVisible);
  useEffect(() => {
    callback.current = onVisible;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) return callback.current();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          callback.current();
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return ref;
}

/**
 * Tilts its content a little towards the pointer and lifts it slightly as the page scrolls past.
 * Nothing moves for people who turn animations off, or on touch screens without a pointer.
 */
export function Tilt({ children, strength = 6, className = '' }: { children: ReactNode; strength?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    let frame = 0;
    let pointer = { x: 0, y: 0 };
    const paint = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      // -1 (top of the screen) .. 1 (bottom): how far through the viewport the element is.
      const through = Math.max(-1, Math.min(1, (box.top + box.height / 2 - window.innerHeight / 2) / window.innerHeight));
      el.style.setProperty('--tilt-x', `${(-pointer.y * strength + through * strength * 0.6).toFixed(2)}deg`);
      el.style.setProperty('--tilt-y', `${(pointer.x * strength).toFixed(2)}deg`);
      el.style.setProperty('--lift', `${(through * -18).toFixed(1)}px`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointer = { x: e.clientX / window.innerWidth - 0.5, y: e.clientY / window.innerHeight - 0.5 };
      schedule();
    };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('scroll', schedule, { passive: true });
    schedule();
    return () => {
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('scroll', schedule);
      cancelAnimationFrame(frame);
    };
  }, [strength]);
  return (
    <div ref={ref} className={`tilt ${className}`}>
      {children}
    </div>
  );
}

/** Counts up to a real number (never an invented one) when it scrolls into view. */
export function CountOnView({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const ref = useOnVisible<HTMLSpanElement>(() => {
    if (reducedMotion()) return;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 1100);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    };
    setShown(0);
    requestAnimationFrame(step);
  });
  return (
    <span ref={ref} className="num">
      {shown}
    </span>
  );
}

// One road for every screen size: the SVG keeps its proportions and scales as a whole.
const ROAD = 'M 30 120 C 170 20, 260 20, 360 90 S 560 170, 680 90 S 880 10, 970 70';

/**
 * A road that draws itself when it scrolls into view, with a truck driving along it and a pin at
 * each end. The steps listed with it light up in turn (data-step on the parent section).
 */
export function RouteLine({ labels }: { labels: [string, string] }) {
  const [on, setOn] = useState(false);
  // With animations off the truck simply waits at the end of the road.
  const [parked, setParked] = useState(false);
  const truck = useRef<SVGAnimateMotionElement>(null);
  const ref = useOnVisible<SVGSVGElement>(() => {
    setOn(true);
    if (reducedMotion()) setParked(true);
    else truck.current?.beginElement();
  });
  return (
    <svg ref={ref} viewBox="0 0 1000 180" className={`route-line h-auto w-full ${on ? 'is-on' : ''}`} role="img" aria-label={`${labels[0]} → ${labels[1]}`}>
      <defs>
        <linearGradient id="road" x1="0" x2="1">
          <stop offset="0%" stopColor="#1640b8" />
          <stop offset="55%" stopColor="#1f5bf0" />
          <stop offset="100%" stopColor="#3b7bff" />
        </linearGradient>
      </defs>
      <path d={ROAD} fill="none" stroke="var(--brand-100)" strokeWidth="14" strokeLinecap="round" />
      <path className="route-draw" d={ROAD} fill="none" stroke="url(#road)" strokeWidth="6" strokeLinecap="round" pathLength={1} />
      <path className="route-dash" d={ROAD} fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="10 14" />
      {/* Start and end pins */}
      <g transform="translate(30 120)">
        <circle r="15" fill="#fff" stroke="var(--brand-600)" strokeWidth="4" />
        <circle r="5" fill="var(--brand-600)" />
      </g>
      <g transform="translate(970 70)">
        <circle className="route-pulse" r="15" fill="var(--sun)" opacity="0.35" />
        <circle r="15" fill="#fff" stroke="var(--sun)" strokeWidth="4" />
        <circle r="5" fill="var(--sun)" />
      </g>
      {/* The truck: same drawing as the brand mark, on a white disc. */}
      <g className="route-truck" transform={parked ? 'translate(970 70)' : undefined}>
        <circle r="22" fill="#fff" stroke="var(--brand-600)" strokeWidth="3" />
        <g transform="translate(-12 -12)">
          <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" fill="none" stroke="var(--brand-600)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="7" cy="17.5" r="1.8" fill="var(--brand-600)" />
          <circle cx="17" cy="17.5" r="1.8" fill="var(--brand-600)" />
        </g>
        {!parked && <animateMotion ref={truck} dur="6s" begin="indefinite" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.45 0 0.25 1" path={ROAD} />}
      </g>
    </svg>
  );
}
