import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';

import { useRevealOnFocus } from '@/components/keyboard-aware';

import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

export type TextFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  /** i18n key of the error to show under the field. */
  error?: string;
  hint?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Password field with a show/hide toggle. */
  secure?: boolean;
};

/**
 * Labelled text input. The border turns coral on focus and to the error colour when invalid;
 * errors show under the field and are announced to screen readers.
 */
export const TextField = forwardRef<TextInputInstance, TextFieldProps>(function TextField(
  { label, error, hint, icon, secure = false, onFocus, onBlur, submitBehavior, returnKeyType, ...rest },
  ref,
) {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const reveal = useRevealOnFocus();

  const borderColor = error ? theme.danger : focused ? theme.accent : theme.backgroundSelected;

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: theme.text, fontFamily: type.bodyMedium }]}>{label}</Text>
      <View style={[styles.box, { backgroundColor: theme.backgroundElement, borderColor }]}>
        {icon && <Ionicons name={icon} size={19} color={focused ? theme.text : theme.textSecondary} />}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={hint}
          placeholderTextColor={theme.textSecondary}
          secureTextEntry={secure && hidden}
          selectionColor={theme.accent}
          onFocus={(event) => {
            setFocused(true);
            reveal();
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[styles.input, { color: theme.text, fontFamily: type.body }]}
          returnKeyType={returnKeyType}
          // "Next" moves to the following field without closing and reopening the keyboard.
          submitBehavior={submitBehavior ?? (returnKeyType === 'next' ? 'submit' : undefined)}
          {...rest}
        />
        {secure && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(hidden ? 'auth.showPassword' : 'auth.hidePassword')}
            hitSlop={12}
            onPress={() => setHidden((value) => !value)}
          >
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={theme.textSecondary} />
          </Pressable>
        )}
      </View>
      {error ? (
        <View style={styles.messageRow}>
          <Ionicons name="alert-circle" size={15} color={theme.danger} />
          <Text accessibilityLiveRegion="polite" style={[styles.message, { color: theme.danger, fontFamily: type.bodyMedium }]}>
            {t(error)}
          </Text>
        </View>
      ) : hint ? (
        <Text style={[styles.message, styles.hint, { color: theme.textSecondary, fontFamily: type.body }]}>{hint}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  label: { fontSize: 14 },
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 16 },
  input: { flex: 1, fontSize: 16, paddingVertical: 14 },
  messageRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  message: { fontSize: 13, lineHeight: 18, flexShrink: 1 },
  hint: { paddingLeft: 2 },
});
