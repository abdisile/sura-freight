'use client';

import type { ReactNode } from 'react';

import { PageHeader } from '@/components/app/Dashboard';
import { usePageMeta } from '@/components/app/page-meta';
import { UnderHero } from '@/components/app/PageHero';

/**
 * One staff page inside the console frame (AdminFrame, in the (console) layout): the page's title
 * row and its content. The frame around it (menu, top bar, bell) stays mounted between pages, and
 * already checked that the visitor is staff with a verified authenticator code; the database checks
 * every read and action again.
 */
export function AdminShell({
  active,
  title,
  subtitle,
  actions,
  crumb,
  children,
}: {
  /** Menu item to highlight when the address alone does not say (the bidding view). */
  active?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** The last breadcrumb on a detail page (a reference, a driver's name). */
  crumb?: string;
  children: ReactNode;
}) {
  usePageMeta({ active, crumb });
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} actions={actions} />
      <UnderHero>{children}</UnderHero>
    </>
  );
}
