'use client';

import { useSyncExternalStore, type ReactNode } from 'react';

function subscribe(onChange: () => void) {
  window.addEventListener('scroll', onChange, { passive: true });
  return () => window.removeEventListener('scroll', onChange);
}

/** Header that floats over the hero and gains a blurred navy backdrop once the page scrolls. */
export function StickyHeader({ children }: { children: ReactNode }) {
  const scrolled = useSyncExternalStore(
    subscribe,
    () => window.scrollY > 12,
    () => false,
  );

  return (
    <header
      data-scrolled={scrolled}
      className="fixed inset-x-0 top-0 z-50 text-white transition-[background-color,box-shadow,backdrop-filter] duration-500 data-[scrolled=true]:bg-navy/80 data-[scrolled=true]:shadow-[0_10px_40px_-20px_rgb(0_0_0/0.6)] data-[scrolled=true]:backdrop-blur-xl"
    >
      {children}
    </header>
  );
}
