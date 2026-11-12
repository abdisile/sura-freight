import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

export type SignUpRole = 'customer' | 'driver';

const OPTIONS: { role: SignUpRole; icon: keyof typeof Ionicons.glyphMap; hintKey: string }[] = [
  { role: 'customer', icon: 'cube', hintKey: 'auth.roleCustomerHint' },
  { role: 'driver', icon: 'car', hintKey: 'auth.roleDriverHint' },
];

/** Two large cards to choose customer or driver at sign-up. */
export function RolePicker({
  value,
  onChange,
  error,
}: {
  value?: SignUpRole;
  onChange: (role: SignUpRole) => void;
  error?: string;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: theme.text, fontFamily: type.bodyMedium }]}>{t('auth.iAm')}</Text>
      <View accessibilityRole="radiogroup" style={styles.row}>
        {OPTIONS.map((option) => (
          <RoleCard
            key={option.role}
            selected={value === option.role}
            icon={option.icon}
            title={t(`role.${option.role}`)}
            hint={t(option.hintKey)}
            onPress={() => {
              onChange(option.role);
            }}
          />
        ))}
      </View>
      {error && <Text style={[styles.error, { color: theme.accentText, fontFamily: type.bodyMedium }]}>{t(error)}</Text>}
    </View>
  );
}

function RoleCard({
  selected,
  icon,
  title,
  hint,
  onPress,
}: {
  selected: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  hint: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${title}. ${hint}`}
      onPress={onPress}
      style={styles.flex}
    >
      <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: selected ? Brand.coral : theme.backgroundSelected }]}>
        <View style={[styles.iconCircle, { backgroundColor: selected ? Brand.coral : theme.backgroundSelected }]}>
          <Ionicons name={icon} size={20} color={selected ? Brand.navy : theme.text} />
        </View>
        <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{title}</Text>
        <Text style={[styles.hint, { color: theme.textSecondary, fontFamily: type.body }]}>{hint}</Text>
        {selected && (
          <View style={styles.check}>
            <Ionicons name="checkmark-circle" size={22} color={Brand.coral} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { fontSize: 14 },
  row: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  card: { borderWidth: 1.5, borderRadius: 20, padding: 16, gap: 8, minHeight: 138 },
  iconCircle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16 },
  hint: { fontSize: 13, lineHeight: 18 },
  check: { position: 'absolute', top: 12, right: 12 },
  error: { fontSize: 13 },
});
