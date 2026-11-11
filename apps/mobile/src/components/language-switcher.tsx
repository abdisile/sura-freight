import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@freight/shared';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { Brand } from '@/constants/theme';
import { typefaceFor } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { selectionFeedback } from '@/lib/haptics';

/** Segmented language chips. `onDark` is for navy backgrounds. */
export function LanguageSwitcher({ onDark = false }: { onDark?: boolean }) {
  const { i18n, t } = useTranslation();
  const theme = useTheme();

  const idleBorder = onDark ? 'rgba(255,255,255,0.25)' : theme.backgroundSelected;
  const idleText = onDark ? 'rgba(255,255,255,0.8)' : theme.textSecondary;
  const activeBg = onDark ? Brand.white : theme.text;
  const activeText = onDark ? Brand.navy : theme.background;

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('language.label')} style={styles.row}>
      {LANGUAGES.map((code: Language) => {
        const selected = i18n.language === code;
        // Each name is drawn in its own script's font, whatever the current language is.
        const face = typefaceFor(code);
        return (
          <Animated.View key={code} layout={LinearTransition.springify().damping(18)}>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                if (!selected) {
                  selectionFeedback();
                  i18n.changeLanguage(code);
                }
              }}
              style={[styles.chip, { borderColor: selected ? activeBg : idleBorder, backgroundColor: selected ? activeBg : 'transparent' }]}
            >
              <Text style={{ color: selected ? activeText : idleText, fontFamily: selected ? face.bodyBold : face.bodyMedium, fontSize: 13 }}>
                {LANGUAGE_NAMES[code]}
              </Text>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
});
