'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { BannerBackdrop, bannerClass } from '@/components/app/PageHero';
import { Icon, type IconName } from '@/components/icons';
import { useNow } from '@/lib/clock';
import { useT } from '@/lib/i18n-client';
import { useUserSession } from '@/lib/user-session';

/*
 * Building blocks of the customer and driver overview pages: a welcome banner with the time of day
 * and the person's first name, and a search-style button inside it.
 */

/** Night-blue welcome banner: greeting, first name, then the page's own headline and action. */
export function HomeHeader({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  const { t } = useT();
  const session = useUserSession();
  const now = useNow();
  const fullName = session.status === 'ready' ? session.name : '';
  const firstName = fullName.split(/\s+/)[0] ?? '';
  const hour = new Date(now || 0).getHours();
  const part = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  return (
    <section className={`${bannerClass} px-6 py-7 sm:px-9 sm:py-9`}>
      <BannerBackdrop />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0 max-w-2xl flex-1">
          <p className="text-sm font-medium text-white/80">{now ? t(`web.greeting.${part}`) : t('web.helloAnon')}</p>
          <p className="truncate font-display text-3xl font-bold leading-tight text-white sm:text-[2.1rem]">{firstName || t('web.helloAnon')}</p>
          <div className="mt-4">{children}</div>
        </div>
        {aside && <div className="relative hidden shrink-0 md:block">{aside}</div>}
      </div>
    </section>
  );
}

/** A white, search-style button in the banner that opens a form or list. */
export function HeroSearchLink({ href, label, icon }: { href: string; label: string; icon: IconName }) {
  return (
    <Link
      href={href}
      className="group mt-5 flex w-full max-w-xl items-center gap-3 rounded-2xl bg-white p-2 pr-4 text-left shadow-lift ring-1 ring-black/5 transition duration-300 hover:-translate-y-0.5"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#1f5bf0] text-white">
        <Icon name={icon} size={20} strokeWidth={2.5} />
      </span>
      <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-[#475569]">{label}</span>
      <Icon name="arrowRight" size={18} className="shrink-0 text-[#1f5bf0] transition group-hover:translate-x-0.5" />
    </Link>
  );
}

/** A decorative illustration for banners: the route mark in a glass tile (decoration only). */
export function BannerArt({ icon }: { icon: IconName }) {
  return (
    <span aria-hidden className="glass grid h-28 w-28 place-items-center rounded-[2rem] text-white">
      <Icon name={icon} size={52} strokeWidth={1.5} />
    </span>
  );
}
