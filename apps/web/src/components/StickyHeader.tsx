'use client';

import { useSyncExternalStore, type ReactNode } from 'react';

function subscribe(onChange: () => void) {
  window.addEventListener('scroll', onChange, { passive: true });
  return () => window.removeEventListener('scroll', onChange);
}

/** Header that floats over the blue hero (white text) and turns into a white, blurred bar once the page scrolls. */
export function StickyHeader({ children }: { children: ReactNode }) {
  const scrolled = useSyncExternalStore(
    subscribe,
    () => window.scrollY > 12,
    () => false,
  );

  return (
    <header
      data-scrolled={scrolled}
      className="group fixed inset-x-0 top-0 z-50 text-white transition-[background-color,box-shadow,color,backdrop-filter] duration-500 data-[scrolled=true]:bg-surface/85 data-[scrolled=true]:text-ink data-[scrolled=true]:shadow-[0_10px_30px_-18px_rgb(var(--glow)/0.45)] data-[scrolled=true]:backdrop-blur-xl"
    >
      {children}
    </header>
  );
}
