'use client';

import Link from 'next/link';
import { createContext, useContext, type ReactNode } from 'react';

import { Icon } from '@/components/icons';

/** Back link for the header of the current page, set by the shell (UserShell `back`). */
export const HeroBack = createContext<{ href: string; label: string } | null>(null);

/**
 * A page banner: one solid brand-blue panel with white text (5:1 or more in both themes). No
 * gradient, glow or pattern. `on-blue` switches the colour tokens inside it to their light forms,
 * so the chips and cards pages put in it stay legible.
 */
export const bannerClass = 'on-blue relative overflow-hidden rounded-2xl bg-banner';

/**
 * A page banner for detail and home pages (a booking, a job, the account): eyebrow, title, a line
 * of text, optional actions and an optional illustration on the right.
 */
export function PageHero({
  eyebrow,
  title,
  body,
  children,
  aside,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  body?: ReactNode;
  children?: ReactNode;
  aside?: ReactNode;
}) {
  const back = useContext(HeroBack);
  return (
    <section className={`${bannerClass} px-6 py-6 sm:px-8 sm:py-7`}>
      {back && (
        <Link
          href={back.href}
          className="mb-4 inline-flex items-center gap-1.5 rounded-lg bg-white/12 py-1.5 pl-2 pr-3 text-sm font-semibold text-white transition-colors hover:bg-white/20"
        >
          <Icon name="arrowLeft" size={15} />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0 max-w-2xl">
          {eyebrow && <p className="text-sm font-medium text-white/80">{eyebrow}</p>}
          <h1 className="mt-1 font-display text-2xl font-bold leading-tight text-white sm:text-[1.75rem]">{title}</h1>
          {body && <p className="mt-2 text-sm text-white/85 sm:text-[15px]">{body}</p>}
          {children && <div className="mt-5 flex flex-wrap gap-3">{children}</div>}
        </div>
        {aside && <div className="hidden sm:block">{aside}</div>}
      </div>
    </section>
  );
}

/** The page's content under its header or banner. (`sheet` is kept for older callers; it no longer changes anything.) */
export function UnderHero({ children }: { children: ReactNode; sheet?: boolean }) {
  return <div className="page-enter relative mt-6 [&>*:first-child]:mt-0">{children}</div>;
}
