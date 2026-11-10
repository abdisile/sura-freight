import { lang } from 'next/root-params';
import { notFound } from 'next/navigation';
import { createTranslator, isLanguage, type Language } from '@freight/shared';

/** Current language from the `[lang]` URL segment. Unknown languages render the 404 page. */
export async function getLanguage(): Promise<Language> {
  const value = await lang();
  if (!isLanguage(value)) notFound();
  return value;
}

/** Server-side translator for the current request's language. */
export async function getT() {
  return createTranslator(await getLanguage());
}
