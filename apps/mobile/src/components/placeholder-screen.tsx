import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

/** Temporary tab content until the real screen is built in its milestone. */
export function PlaceholderScreen({ titleKey, icon = 'construct' }: { titleKey: string; icon?: keyof typeof Ionicons.glyphMap }) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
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
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, gap: 20 },
  card: { borderRadius: 28, padding: 28, alignItems: 'center', gap: 16 },
  iconCircle: { width: 68, height: 68, borderRadius: 34, backgroundColor: Brand.coral, alignItems: 'center', justifyContent: 'center' },
  cardText: { textAlign: 'center' },
});
