'use client';

import Link from 'next/link';
import { createContext, useContext, type ReactNode } from 'react';

import { Icon } from '@/components/icons';

/** Back link for the header of the current page, set by the shell (UserShell `back`). */
export const HeroBack = createContext<{ href: string; label: string } | null>(null);

/** The banner's night gradient, with two soft glows and a faint grid (decoration only). */
export function BannerBackdrop() {
  return (
    <>
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-[#7c3aed]/45 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/4 h-64 w-96 rounded-full bg-[#06b6d4]/25 blur-3xl" />
      <div aria-hidden className="grid-lines opacity-70" />
    </>
  );
}

export const bannerClass =
  'night animate-rise relative isolate overflow-hidden rounded-3xl shadow-lift ring-1 ring-white/10 [background:linear-gradient(120deg,#0c1440_0%,#1640b8_58%,#5b3fd0_100%)]';

/**
 * A page banner for detail and home pages (a booking, a job, the account): a night-blue gradient
 * card with white text, so the white chips and labels pages put in it stay legible in both themes.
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
    <section className={`${bannerClass} px-6 py-7 sm:px-8 sm:py-8`}>
      <BannerBackdrop />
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
        <div className="min-w-0 max-w-2xl">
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

/** The page's content under its header or banner. (`sheet` is kept for older callers; it no longer changes anything.) */
export function UnderHero({ children }: { children: ReactNode; sheet?: boolean }) {
  return <div className="page-enter relative mt-6 [&>*:first-child]:mt-0">{children}</div>;
}
