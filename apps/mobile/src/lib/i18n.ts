import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { i18nBaseOptions, isLanguage, pickLanguage } from '@freight/shared';

const STORAGE_KEY = 'language';

// Same translation files as the website (packages/shared). The device language decides the first
// language; a language the user picks is remembered on this device. Saving it to the profile comes in M3.
// eslint-disable-next-line import/no-named-as-default-member
i18n.use(initReactI18next).init({
  ...i18nBaseOptions,
  supportedLngs: [...i18nBaseOptions.supportedLngs],
  lng: pickLanguage(getLocales().map((locale) => locale.languageTag)),
  initAsync: false,
});

AsyncStorage.getItem(STORAGE_KEY)
  .then((saved) => {
    // eslint-disable-next-line import/no-named-as-default-member
    if (isLanguage(saved) && saved !== i18n.language) i18n.changeLanguage(saved);
  })
  .catch(() => {
    // Storage unavailable: keep the device language.
  });

i18n.on('languageChanged', (language) => {
  AsyncStorage.setItem(STORAGE_KEY, language).catch(() => {});
});

export default i18n;
