'use client';

import { createContext, useCallback, useContext, useLayoutEffect, useState } from 'react';

/*
 * The dashboards keep one frame (sidebar, top bar, bell, account menu) mounted in a layout while
 * only the page inside it changes. A page tells the frame the little it needs that the address
 * alone does not say: which menu item to highlight, the last breadcrumb (a reference, a name) and
 * the parent page of a detail page. Set before the browser paints (layout effect), so the top bar
 * never shows the previous page's breadcrumb; cleared when the page goes away or is hidden.
 */

export type PageMeta = {
  /** Menu item to highlight when the address alone does not say (the bidding view of the shipments list). */
  active?: string;
  /** The last breadcrumb: a booking reference, a job code, a driver's name, or the page title. */
  crumb?: string;
  /** The page between the section and this one (path after /[lang]). */
  back?: { href: string; label: string };
};

type Setter = (owner: object, meta: PageMeta | null) => void;

const PageMetaContext = createContext<Setter | null>(null);
export const PageMetaProvider = PageMetaContext.Provider;

/** For pages: tell the frame around them about this page. */
export function usePageMeta(meta: PageMeta) {
  const set = useContext(PageMetaContext);
  const key = JSON.stringify(meta);
  useLayoutEffect(() => {
    if (!set) return;
    const owner = {};
    set(owner, JSON.parse(key) as PageMeta);
    return () => set(owner, null);
  }, [set, key]);
}

/** For frames: the current page's meta and the setter to provide to pages. */
export function usePageMetaState(): [PageMeta | null, Setter] {
  const [state, setState] = useState<{ owner: object; meta: PageMeta } | null>(null);
  const set = useCallback<Setter>((owner, meta) => {
    // A page that leaves only clears what it set itself, never the next page's meta.
    setState((current) => (meta ? { owner, meta } : current?.owner === owner ? null : current));
  }, []);
  return [state?.meta ?? null, set];
}
