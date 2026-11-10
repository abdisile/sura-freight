import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { i18nBaseOptions, pickLanguage } from '@freight/shared';

// Same translation files as the website (packages/shared). Device language decides the start language;
// the user can switch at any time. Saving the choice to the profile comes in M3.
// eslint-disable-next-line import/no-named-as-default-member
i18n.use(initReactI18next).init({
  ...i18nBaseOptions,
  supportedLngs: [...i18nBaseOptions.supportedLngs],
  lng: pickLanguage(getLocales().map((locale) => locale.languageTag)),
  initAsync: false,
});

export default i18n;
