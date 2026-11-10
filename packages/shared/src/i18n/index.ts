import am from './locales/am.json';
import en from './locales/en.json';
import om from './locales/om.json';
import reviewStatus from './review-status.json';

/** en = English, om = Afaan Oromo, am = Amharic. */
export const LANGUAGES = ['en', 'om', 'am'] as const;
export type Language = (typeof LANGUAGES)[number];

/** PLACEHOLDER(D-47): default/fallback language not decided yet. */
export const FALLBACK_LANGUAGE: Language = 'en';

/** Language names are always shown in their own language. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English',
  om: 'Afaan Oromoo',
  am: 'አማርኛ',
};

export const resources = {
  en: { translation: en },
  om: { translation: om },
  am: { translation: am },
} as const;

/** Which languages still contain machine-drafted text that a fluent speaker must review (D-48). */
export const TRANSLATION_REVIEW_STATUS = reviewStatus;

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/** Picks the first supported language from a list of locale tags such as "am-ET" or "en-GB". */
export function pickLanguage(tags: readonly (string | null | undefined)[]): Language {
  for (const tag of tags) {
    const code = tag?.toLowerCase().split(/[-_]/)[0];
    if (isLanguage(code)) return code;
  }
  return FALLBACK_LANGUAGE;
}

/** Shared i18next options so web and mobile behave the same. */
export const i18nBaseOptions = {
  resources,
  fallbackLng: FALLBACK_LANGUAGE,
  supportedLngs: [...LANGUAGES],
  interpolation: { escapeValue: false },
  returnNull: false,
} as const;

export type TranslateParams = Record<string, string | number>;

function lookup(messages: unknown, key: string): string | undefined {
  const value = key.split('.').reduce<unknown>(
    (node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined),
    messages,
  );
  return typeof value === 'string' ? value : undefined;
}

/**
 * Plain translator for server-rendered web pages (no i18next instance needed).
 * Falls back to the fallback language, then to the key itself, so a missing string is visible, never blank.
 * Interpolation uses the same `{{name}}` syntax as i18next.
 */
export function createTranslator(language: Language) {
  return (key: string, params?: TranslateParams): string => {
    const text =
      lookup(resources[language].translation, key) ??
      lookup(resources[FALLBACK_LANGUAGE].translation, key) ??
      key;
    return params ? text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(params[name] ?? '')) : text;
  };
}
