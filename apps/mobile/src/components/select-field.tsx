import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Tints, type Tint } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

export type SelectOption = { value: string; label: string; icon?: keyof typeof MaterialCommunityIcons.glyphMap; tint?: Tint };

/**
 * A compact field for long lists (regions, types of goods): it shows the choice in one line and opens
 * a sheet from the bottom with the full list, a search box for long lists, and check marks. One choice
 * closes the sheet at once; with `multiple`, "Done" closes it. Same props as ChoiceChips.
 */
export function SelectField({
  label,
  options,
  value,
  onChange,
  multiple = false,
  error,
  errorText,
  placeholder,
  icon = 'chevron-down',
  leadingIcon,
}: {
  label: string;
  options: SelectOption[];
  value: string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
  error?: string;
  /** Already translated error text (`error` is the i18n key). */
  errorText?: string;
  placeholder?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  leadingIcon?: keyof typeof Ionicons.glyphMap;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const chosen = options.filter((o) => value.includes(o.value));
  const summary =
    chosen.length === 0 ? null : chosen.length <= 2 ? chosen.map((o) => o.label).join(', ') : `${chosen.slice(0, 2).map((o) => o.label).join(', ')} +${chosen.length - 2}`;
  const searchable = options.length > 8;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);
  const single = chosen.length === 1 && !multiple ? chosen[0] : null;

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const pick = (option: SelectOption) => {
    if (multiple) {
      onChange(value.includes(option.value) ? value.filter((v) => v !== option.value) : [...value, option.value]);
    } else {
      onChange([option.value]);
      close();
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: theme.text, fontFamily: type.bodyMedium }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${summary ?? placeholder ?? t('mobile.select.placeholder')}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.box,
          { backgroundColor: theme.backgroundElement, borderColor: error ? theme.danger : theme.backgroundSelected, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        {single?.icon ? (
          <MaterialCommunityIcons name={single.icon} size={20} color={single.tint ? Tints[single.tint].fg : theme.primary} />
        ) : leadingIcon ? (
          <Ionicons name={leadingIcon} size={19} color={theme.textSecondary} />
        ) : null}
        <Text numberOfLines={1} style={[styles.value, { color: summary ? theme.text : theme.textSecondary, fontFamily: summary ? type.bodyMedium : type.body }]}>
          {summary ?? placeholder ?? t('mobile.select.placeholder')}
        </Text>
        {multiple && chosen.length > 0 && (
          <View style={[styles.count, { backgroundColor: theme.primaryFaint }]}>
            <Text style={[styles.countText, { color: theme.primaryText, fontFamily: type.bodyBold }]}>{chosen.length}</Text>
          </View>
        )}
        <Ionicons name={icon} size={18} color={theme.textSecondary} />
      </Pressable>
      {error && errorText ? (
        <View style={styles.messageRow}>
          <Ionicons name="alert-circle" size={15} color={theme.danger} />
          <Text accessibilityLiveRegion="polite" style={[styles.message, { color: theme.danger, fontFamily: type.bodyMedium }]}>
            {errorText}
          </Text>
        </View>
      ) : null}

      <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
        <Animated.View entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)} style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('mobile.select.close')} style={StyleSheet.absoluteFill} onPress={close} />
        </Animated.View>
        <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap} pointerEvents="box-none">
          <Animated.View
            entering={SlideInDown.duration(260).reduceMotion(ReduceMotion.System)}
            accessibilityViewIsModal
            style={[styles.sheet, { backgroundColor: theme.surface, paddingBottom: insets.bottom + 14 }]}
          >
            <View style={[styles.handle, { backgroundColor: theme.line }]} />
            <View style={styles.head}>
              <Text accessibilityRole="header" style={[styles.title, { color: theme.text, fontFamily: type.heading }]} numberOfLines={1}>
                {label}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t('mobile.select.close')} hitSlop={10} onPress={close} style={[styles.closeBtn, { backgroundColor: theme.primaryFaint }]}>
                <Ionicons name="close" size={20} color={theme.text} />
              </Pressable>
            </View>
            {searchable && (
              <View style={[styles.search, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]}>
                <Ionicons name="search" size={18} color={theme.textSecondary} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t('mobile.select.search')}
                  placeholderTextColor={theme.textSecondary}
                  accessibilityLabel={t('mobile.select.search')}
                  autoCorrect={false}
                  style={[styles.searchInput, { color: theme.text, fontFamily: type.body }]}
                />
              </View>
            )}
            <FlatList
              data={shown}
              keyExtractor={(o) => o.value}
              keyboardShouldPersistTaps="handled"
              style={styles.list}
              ListEmptyComponent={<Text style={[styles.empty, { color: theme.textSecondary, fontFamily: type.body }]}>{t('mobile.select.noMatch')}</Text>}
              renderItem={({ item }) => {
                const selected = value.includes(item.value);
                const tint = item.tint ? Tints[item.tint] : null;
                return (
                  <Pressable
                    accessibilityRole={multiple ? 'checkbox' : 'radio'}
                    accessibilityState={multiple ? { checked: selected } : { selected }}
                    onPress={() => pick(item)}
                    style={({ pressed }) => [styles.option, { backgroundColor: selected ? theme.primaryFaint : pressed ? theme.background : 'transparent' }]}
                  >
                    {item.icon ? (
                      <View style={[styles.optionIcon, { backgroundColor: tint?.bg ?? theme.primaryFaint }]}>
                        <MaterialCommunityIcons name={item.icon} size={20} color={tint?.fg ?? theme.primary} />
                      </View>
                    ) : null}
                    <Text style={[styles.optionText, { color: theme.text, fontFamily: selected ? type.bodyBold : type.body }]}>{item.label}</Text>
                    {multiple ? (
                      <View style={[styles.check, { borderColor: selected ? theme.primary : theme.line, backgroundColor: selected ? theme.primary : 'transparent' }]}>
                        {selected && <Ionicons name="checkmark" size={15} color={theme.onPrimary} />}
                      </View>
                    ) : selected ? (
                      <Ionicons name="checkmark-circle" size={22} color={theme.primary} />
                    ) : null}
                  </Pressable>
                );
              }}
            />
            {multiple && (
              <View style={styles.done}>
                <Button
                  label={chosen.length ? `${t('mobile.select.done')} · ${t('mobile.select.selected', { count: chosen.length })}` : t('mobile.select.done')}
                  icon="checkmark"
                  iconPosition="left"
                  onPress={close}
                />
              </View>
            )}
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  label: { fontSize: 14 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 16 },
  value: { flex: 1, fontSize: 16 },
  count: { minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 13 },
  messageRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  message: { fontSize: 13, lineHeight: 18, flexShrink: 1 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '82%', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingHorizontal: 18 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  title: { flex: 1, fontSize: 19 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, minHeight: 48, marginBottom: 8 },
  searchInput: { flex: 1, fontSize: 15.5, paddingVertical: 10 },
  list: { flexGrow: 0 },
  empty: { textAlign: 'center', paddingVertical: 24, fontSize: 14.5 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 12, borderRadius: 14, marginVertical: 1 },
  optionIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  optionText: { flex: 1, fontSize: 16 },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  done: { paddingTop: 10 },
});
