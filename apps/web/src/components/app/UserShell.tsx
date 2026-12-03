'use client';

import type { ReactNode } from 'react';

import { PageHeader } from '@/components/app/Dashboard';
import { usePageMeta } from '@/components/app/page-meta';
import { HeroBack, UnderHero } from '@/components/app/PageHero';
import { useT } from '@/lib/i18n-client';
import { useUserSession } from '@/lib/user-session';

/**
 * One customer or driver page inside the frame (UserFrame, in the (app) layout): the page's banner
 * (`hero`) or title row, and its content. The frame around it (menu, top bar, bell) stays mounted
 * between pages and already sent anyone of another role to their own area; the database enforces
 * the same rules whatever the page shows. Without `role`, the page is shared (notifications,
 * account, support) and follows the session.
 */
export function UserShell({
  role: wanted,
  active,
  title,
  subtitle,
  actions,
  hero,
  back,
  crumb,
  children,
}: {
  role?: 'customer' | 'driver';
  /** Menu item to highlight (path after /[lang]) when it is not the one the address starts with. */
  active?: string;
  /** Kept for older callers: the frame reads the address itself. */
  path?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** A banner (PageHero) instead of the plain page header. */
  hero?: ReactNode;
  /** Back link (path after /[lang]). */
  back?: { href: string; label: string };
  /** The last breadcrumb, when the title is not plain text (a booking reference, a job code). */
  crumb?: string;
  /** Older pages pass this; the bell is always in the top bar now. */
  bellInHero?: boolean;
  children: ReactNode;
}) {
  const { lang } = useT();
  const role = useSignedInRole();
  usePageMeta({ active, back, crumb: crumb ?? (typeof title === 'string' ? title : undefined) });

  // The frame is already redirecting someone of the other role: show nothing meanwhile.
  if (wanted && role !== wanted) return null;
  const backLink = back ? { href: `/${lang}${back.href}`, label: back.label } : null;
  return (
    <>
      <HeroBack.Provider value={backLink}>{hero ?? <PageHeader title={title ?? ''} subtitle={subtitle} actions={actions} back={backLink} />}</HeroBack.Provider>
      <UnderHero>{children}</UnderHero>
    </>
  );
}

/** The signed-in customer's or driver's role (null while loading, signed out, or for staff). */
export function useSignedInRole(): 'customer' | 'driver' | null {
  const session = useUserSession();
  return session.status === 'ready' && session.role !== 'admin' ? session.role : null;
}

export { PageHero } from '@/components/app/PageHero';
