'use client';

import Link from 'next/link';
import { createContext, useContext, type ReactNode } from 'react';

import { Icon } from '@/components/icons';

/** Back link for the header of the current page, set by the shell (UserShell `back`). */
export const HeroBack = createContext<{ href: string; label: string } | null>(null);

/**
 * The blue header block, as in the app (apps/mobile/src/components/curved-header.tsx): brand
 * gradient, two faint circles, large rounded bottom corners. The shells pull the page's first
 * block up over its bottom edge.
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
    <section className="bg-hero hero-circles animate-rise relative overflow-hidden rounded-b-[2rem] rounded-t-[1.25rem] px-6 pb-16 pt-6 shadow-lift sm:px-9 sm:pb-20 sm:pt-8">
      <div className="hero-dots pointer-events-none absolute inset-0 opacity-30" aria-hidden />
      {/* A soft aqua glow (the third colour, used sparingly on role pages). */}
      <div className="pointer-events-none absolute -bottom-28 -right-16 h-72 w-72 rounded-full bg-aqua-400/35 blur-3xl" aria-hidden />
      {back && (
        <Link
          href={back.href}
          className="relative mb-4 inline-flex items-center gap-1.5 rounded-full bg-white/15 py-1.5 pl-2 pr-3.5 text-sm font-semibold text-white transition hover:bg-white/25 active:scale-95"
        >
          <span className="grid h-6 w-6 place-items-center rounded-full bg-white/20">
            <Icon name="arrowLeft" size={15} />
          </span>
          {back.label}
        </Link>
      )}
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0 max-w-xl">
          {eyebrow && <p className="text-sm font-semibold text-white/80">{eyebrow}</p>}
          <h1 className="mt-1 font-display text-2xl font-bold leading-tight text-white sm:text-3xl">{title}</h1>
          {body && <p className="mt-2 text-sm text-white/85 sm:text-base">{body}</p>}
          {children && <div className="mt-5 flex flex-wrap gap-3">{children}</div>}
        </div>
        {aside && <div className="relative hidden sm:block">{aside}</div>}
      </div>
    </section>
  );
}

/**
 * The page's content, its first block overlapping the header's rounded edge. With `sheet`, the
 * content sits on one white rounded sheet instead (pages that open with text or filters).
 */
export function UnderHero({ children, sheet = false }: { children: ReactNode; sheet?: boolean }) {
  if (sheet) {
    return (
      <div className="page-enter relative z-10 -mt-10 rounded-[1.75rem] border border-line bg-surface p-4 shadow-soft sm:mx-4 sm:p-6 [&>*:first-child]:mt-0">{children}</div>
    );
  }
  return <div className="page-enter relative z-10 -mt-10 px-2 sm:px-4 [&>*:first-child]:mt-0">{children}</div>;
}
