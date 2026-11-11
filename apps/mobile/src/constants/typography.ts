import { useTranslation } from 'react-i18next';

/**
 * Typefaces (same family choices as the website):
 *  - display: Bricolage Grotesque, for headlines
 *  - body:    Plus Jakarta Sans
 *  - accent:  Fraunces italic, for emphasised words
 * None of these has Ethiopic letters, so Amharic uses Noto Sans Ethiopic in every role.
 * All fonts are bundled in the app (loaded in src/app/_layout.tsx), never downloaded at runtime.
 */
export type Typeface = {
  display: string;
  displayMedium: string;
  body: string;
  bodyMedium: string;
  bodyBold: string;
  accent: string;
  /** Italic is only applied where the accent font has a true italic. */
  accentItalic: boolean;
};

const latin: Typeface = {
  display: 'BricolageGrotesque_800ExtraBold',
  displayMedium: 'BricolageGrotesque_600SemiBold',
  body: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
  accent: 'Fraunces_400Regular_Italic',
  accentItalic: true,
};

const ethiopic: Typeface = {
  display: 'NotoSansEthiopic_800ExtraBold',
  displayMedium: 'NotoSansEthiopic_600SemiBold',
  body: 'NotoSansEthiopic_400Regular',
  bodyMedium: 'NotoSansEthiopic_600SemiBold',
  bodyBold: 'NotoSansEthiopic_600SemiBold',
  accent: 'NotoSansEthiopic_400Regular',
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
