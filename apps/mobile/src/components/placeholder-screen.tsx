import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Button } from './button';
import { LanguageSwitcher } from './language-switcher';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

/** Temporary screen used until the real screen is built in its milestone. */
export function PlaceholderScreen({
  titleKey,
  icon = 'construct',
  showBack = false,
}: {
  titleKey: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Show a back button (for screens pushed on the stack rather than tabs). */
  showBack?: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.topRow}>
            {showBack ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('nav.backToStart')}
                hitSlop={10}
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
                style={[styles.back, { backgroundColor: theme.backgroundElement }]}
              >
                <Ionicons name="chevron-back" size={22} color={theme.text} />
              </Pressable>
            ) : (
              <View />
            )}
            <LanguageSwitcher />
          </View>

          <Animated.View entering={FadeInDown.duration(500).springify().damping(18)}>
            <ThemedText type="title">{t(titleKey)}</ThemedText>
          </Animated.View>

          <Animated.View
            entering={FadeInDown.delay(120).duration(500).springify().damping(18)}
            style={[styles.card, { backgroundColor: theme.backgroundElement }]}
          >
            <Animated.View entering={ZoomIn.delay(260).springify().damping(12)} style={styles.iconCircle}>
              <Ionicons name={icon} size={30} color={Brand.navy} />
            </Animated.View>
            <ThemedText themeColor="textSecondary" style={styles.cardText}>
              {t('placeholder.comingSoon')}
            </ThemedText>
          </Animated.View>

          {/* Development navigation only; sign-in and role routing replace this in M3. */}
          {!showBack && (
            <Animated.View entering={FadeInDown.delay(240).duration(500)}>
              <Button
                label={t('nav.backToStart')}
                variant="outline"
                size="md"
                icon="arrow-back"
                iconPosition="left"
                onPress={() => router.dismissTo('/')}
              />
            </Animated.View>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, gap: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 28, padding: 28, alignItems: 'center', gap: 16 },
  iconCircle: { width: 68, height: 68, borderRadius: 34, backgroundColor: Brand.coral, alignItems: 'center', justifyContent: 'center' },
  cardText: { textAlign: 'center' },
});
