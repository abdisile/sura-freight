import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@freight/shared';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from './themed-text';

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('language.label')} style={styles.row}>
      {LANGUAGES.map((code: Language) => {
        const selected = i18n.language === code;
        return (
          <Pressable
            key={code}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => i18n.changeLanguage(code)}
            style={styles.item}
          >
            <ThemedText type={selected ? 'smallBold' : 'small'} style={selected ? styles.selected : undefined}>
              {LANGUAGE_NAMES[code]}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  item: { paddingVertical: 6 },
  selected: { textDecorationLine: 'underline' },
});
