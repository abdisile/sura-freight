import { Ionicons } from '@expo/vector-icons';
import { formatEthiopianPhone } from '@freight/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';

import { Button } from './button';
import { LanguageSwitcher } from './language-switcher';

/** Account tab for customers and drivers: who is signed in, language, sign out. */
export function AccountScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session, profile, signOut } = useAuth();
  const [busy, setBusy] = useState(false);

  const name = profile?.full_name ?? '';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const rows: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }[] = [
    { icon: 'mail-outline', label: t('account.email'), value: session?.user.email ?? '' },
    { icon: 'call-outline', label: t('account.phone'), value: profile?.phone ? formatEthiopianPhone(profile.phone) : '' },
    { icon: 'briefcase-outline', label: t('account.role'), value: profile ? t(`role.${profile.role}`) : '' },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <Animated.Text entering={FadeInDown.duration(450)} style={[styles.title, { color: theme.text, fontFamily: type.display }]}>
            {t('account.title')}
          </Animated.Text>

          <Animated.View entering={FadeInDown.delay(80).duration(450)} style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.avatar}>
              <Text style={[styles.initials, { fontFamily: type.display }]}>{initials || '?'}</Text>
            </View>
            <View style={styles.flex}>
              <Text style={[styles.name, { color: theme.text, fontFamily: type.bodyBold }]} numberOfLines={1}>{name}</Text>
              {profile && (
                <View style={styles.badge}>
                  <Text style={[styles.badgeText, { fontFamily: type.bodyBold }]}>{t(`role.${profile.role}`)}</Text>
                </View>
              )}
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(160).duration(450)} style={[styles.list, { backgroundColor: theme.backgroundElement }]}>
            {rows.map((row, index) => (
              <View key={row.label} style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.backgroundSelected }]}>
                <Ionicons name={row.icon} size={20} color={theme.textSecondary} />
                <View style={styles.flex}>
                  <Text style={[styles.rowLabel, { color: theme.textSecondary, fontFamily: type.body }]}>{row.label}</Text>
                  <Text style={[styles.rowValue, { color: theme.text, fontFamily: type.bodyMedium }]} numberOfLines={1}>{row.value}</Text>
                </View>
              </View>
            ))}
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(240).duration(450)} style={styles.section}>
            <Text style={[styles.rowLabel, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{t('account.language')}</Text>
            <LanguageSwitcher />
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(320).duration(450)}>
            <Button
              label={t('auth.signOut')}
              variant="outline"
              icon="log-out-outline"
              iconPosition="left"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                await signOut();
              }}
            />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, gap: 18, paddingBottom: 40 },
  title: { fontSize: 40, lineHeight: 46, letterSpacing: -1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 24, padding: 18 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: Brand.coral, alignItems: 'center', justifyContent: 'center' },
  initials: { color: Brand.navy, fontSize: 20 },
  flex: { flex: 1, gap: 4 },
  name: { fontSize: 18 },
  badge: { alignSelf: 'flex-start', backgroundColor: Brand.navy, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { color: Brand.cream, fontSize: 12 },
  list: { borderRadius: 24, paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  rowLabel: { fontSize: 13 },
  rowValue: { fontSize: 16 },
  section: { gap: 10 },
});
