'use client';

import { useParams } from 'next/navigation';
import { useMemo } from 'react';
import { createTranslator, isLanguage, type Language } from '@freight/shared';

/** Language and translator for Client Components, from the `[lang]` URL segment. */
export function useT(): { lang: Language; t: ReturnType<typeof createTranslator> } {
  const params = useParams<{ lang: string }>();
  const lang: Language = isLanguage(params.lang) ? params.lang : 'en';
  return useMemo(() => ({ lang, t: createTranslator(lang) }), [lang]);
}
