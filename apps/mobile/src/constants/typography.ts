import { useTranslation } from 'react-i18next';

/**
 * Typefaces (docs/DESIGN.md, same as the website):
 *  - display / heading: Poppins, for titles, numbers in stat cards and buttons
 *  - body:              Plus Jakarta Sans
 * Neither has Ethiopic letters, so Amharic uses Noto Sans Ethiopic in every role.
 * All fonts are bundled in the app (loaded in src/app/_layout.tsx), never downloaded at runtime.
 */
export type Typeface = {
  display: string;
  displayMedium: string;
  heading: string;
  body: string;
  bodyMedium: string;
  bodyBold: string;
  /** Emphasised words in headlines (was a serif italic before the 2026-11-28 redesign). */
  accent: string;
  /** Italic is only applied where the accent font has a true italic. */
  accentItalic: boolean;
};

const latin: Typeface = {
  display: 'Poppins_800ExtraBold',
  displayMedium: 'Poppins_600SemiBold',
  heading: 'Poppins_700Bold',
  body: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
  accent: 'Poppins_700Bold',
  accentItalic: false,
};

const ethiopic: Typeface = {
  display: 'NotoSansEthiopic_800ExtraBold',
  displayMedium: 'NotoSansEthiopic_600SemiBold',
  heading: 'NotoSansEthiopic_800ExtraBold',
  body: 'NotoSansEthiopic_400Regular',
  bodyMedium: 'NotoSansEthiopic_600SemiBold',
  bodyBold: 'NotoSansEthiopic_600SemiBold',
  accent: 'NotoSansEthiopic_800ExtraBold',
  accentItalic: false,
};

export function typefaceFor(language: string): Typeface {
  return language === 'am' ? ethiopic : latin;
}

/** Typeface for the current app language; re-renders when the language changes. */
export function useTypeface(): Typeface {
  const { i18n } = useTranslation();
  return typefaceFor(i18n.language);
}
