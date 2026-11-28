import { Ionicons } from '@expo/vector-icons';
import { LANGUAGE_NAMES, LANGUAGES, isLanguage, type Language } from '@freight/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Brand } from '@/constants/theme';
import { typefaceFor, useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

/**
 * Compact language picker: one small button with the current language that opens a short
 * list (bottom sheet). `onDark` is for the green headers.
 */
export function LanguageSwitcher({ onDark = false }: { onDark?: boolean }) {
  const { i18n, t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const [open, setOpen] = useState(false);
  const current: Language = isLanguage(i18n.language) ? i18n.language : 'en';

  const fg = onDark ? Brand.cream : theme.text;
  const border = onDark ? 'rgba(255,255,255,0.35)' : theme.backgroundSelected;
  const fill = onDark ? 'rgba(255,255,255,0.14)' : theme.surface;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('language.label')}: ${LANGUAGE_NAMES[current]}`}
        hitSlop={6}
        onPress={() => setOpen(true)}
        style={[styles.button, { borderColor: border, backgroundColor: fill }]}
      >
        <Ionicons name="globe-outline" size={16} color={fg} />
        <Text style={[styles.buttonText, { color: fg, fontFamily: typefaceFor(current).bodyMedium }]}>{LANGUAGE_NAMES[current]}</Text>
        <Ionicons name="chevron-down" size={14} color={fg} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel={t('language.label')} style={styles.backdrop} onPress={() => setOpen(false)}>
          <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: theme.background }]}>
            <Text style={[styles.sheetTitle, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{t('language.label')}</Text>
            <View accessibilityRole="radiogroup">
              {LANGUAGES.map((code) => {
                const selected = code === current;
                return (
                  <Pressable
                    key={code}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setOpen(false);
                      if (!selected) i18n.changeLanguage(code);
                    }}
                    style={[styles.option, selected && { backgroundColor: theme.primaryFaint }]}
                  >
                    {/* Each name is drawn in its own script's font. */}
                    <Text style={[styles.optionText, { color: theme.text, fontFamily: typefaceFor(code).bodyMedium }]}>{LANGUAGE_NAMES[code]}</Text>
                    {selected && <Ionicons name="checkmark" size={20} color={theme.accentText} />}
                  </Pressable>
                );
              })}
            </View>
          </SafeAreaView>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, minHeight: 36, alignSelf: 'flex-start' },
  buttonText: { fontSize: 13 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 12, gap: 6 },
  sheetTitle: { fontSize: 13, paddingHorizontal: 12, paddingBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, borderRadius: 14, paddingHorizontal: 12 },
  optionText: { fontSize: 17 },
});
