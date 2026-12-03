'use client';

import Link from 'next/link';
import type { MouseEvent, ReactNode } from 'react';

import { useT } from '@/lib/i18n-client';

/**
 * The logo link to the landing page (/<lang>). On the landing page itself a plain link would do
 * nothing visible, so there it scrolls smoothly back to the top (instantly with reduced motion) and
 * drops any #section from the address. Everywhere else it is a normal link.
 */
export function HomeLink({ className, children, onNavigate }: { className?: string; children: ReactNode; onNavigate?: () => void }) {
  const { lang } = useT();
  const home = `/${lang}`;

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onNavigate?.();
    // Let the browser handle new tabs and windows.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    if (window.location.pathname.replace(/\/+$/, '') !== home) return;
    event.preventDefault();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    if (window.location.hash) history.replaceState(history.state, '', home + window.location.search);
  };

  return (
    <Link href={home} onClick={onClick} className={className}>
      {children}
    </Link>
  );
}
