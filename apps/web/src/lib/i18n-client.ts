'use client';

import { createElement, createContext, useContext, useMemo, type ReactNode } from 'react';
import { createTranslator, type Language } from '@freight/shared';

/*
 * The page's language for Client Components. The root layout knows it from the `[lang]` segment
 * and provides it here, so components never read the URL for it: reading params (useParams) would
 * make every component on a detail page wait for the booking or job id while a page is
 * prerendered, and with it the dashboard frame around the page.
 */
const LangContext = createContext<Language>('en');

export function LangProvider({ lang, children }: { lang: Language; children: ReactNode }) {
  return createElement(LangContext.Provider, { value: lang }, children);
}

/** Language and translator for Client Components. */
export function useT(): { lang: Language; t: ReturnType<typeof createTranslator> } {
  const lang = useContext(LangContext);
  return useMemo(() => ({ lang, t: createTranslator(lang) }), [lang]);
}
