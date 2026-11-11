import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LanguageSwitcher } from './language-switcher';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

/** Temporary screen used until the real screen is built in its milestone. */
export function PlaceholderScreen({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.inner}>
        <LanguageSwitcher />
        <ThemedText type="subtitle">{t(titleKey)}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('placeholder.comingSoon')}</ThemedText>
        {/* Development navigation only; sign-in and role routing replace this in M3. */}
        <Link href="/" dismissTo>
          <ThemedText type="linkPrimary">{t('nav.backToStart')}</ThemedText>
        </Link>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: { flex: 1, padding: 16, gap: 16 },
});
