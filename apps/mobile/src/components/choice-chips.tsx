import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

type Option = { value: string; label: string };

/**
 * Wrapping chips for choosing one value (`multiple` false) or several. Selected chips are coral
 * with a check mark; each chip is at least 40pt tall.
 */
export function ChoiceChips({
  label,
  options,
  value,
  onChange,
  multiple = false,
  error,
  errorText,
}: {
  label?: string;
  options: Option[];
  value: string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
  error?: string;
  /** Already translated error text (`error` is the i18n key, kept for screen readers). */
  errorText?: string;
}) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={styles.wrap}>
      {label && <Text style={[styles.label, { color: theme.text, fontFamily: type.bodyMedium }]}>{label}</Text>}
      <View accessibilityRole={multiple ? undefined : 'radiogroup'} style={styles.row}>
        {options.map((option) => {
          const selected = value.includes(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityState={multiple ? { checked: selected } : { selected }}
              onPress={() => {
                if (multiple) onChange(selected ? value.filter((v) => v !== option.value) : [...value, option.value]);
                else onChange([option.value]);
              }}
              style={[
                styles.chip,
                selected
                  ? { backgroundColor: Brand.coral, borderColor: Brand.coral }
                  : { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected },
              ]}
            >
              {selected && multiple && <Ionicons name="checkmark" size={15} color={Brand.navy} />}
              <Text style={{ color: selected ? Brand.navy : theme.text, fontFamily: selected ? type.bodyBold : type.bodyMedium, fontSize: 14 }}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error && errorText && (
        <Text accessibilityLiveRegion="polite" style={[styles.error, { color: theme.accentText, fontFamily: type.bodyMedium }]}>
          {errorText}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { fontSize: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  error: { fontSize: 13 },
});
