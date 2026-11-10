import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

export default function WelcomeScreen() {
  const { t } = useTranslation();
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.inner}>
        <LanguageSwitcher />
        <ThemedText type="smallBold">{t('app.name')}</ThemedText>
        <ThemedText type="subtitle">{t('app.tagline')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('welcome.subtitle')}</ThemedText>

        {/* Development navigation to placeholder areas; replaced by sign-in and role routing in M3. */}
        <View style={styles.links}>
          <Link href="/sign-in"><ThemedText type="linkPrimary">{t('auth.signIn')}</ThemedText></Link>
          <Link href="/sign-up"><ThemedText type="linkPrimary">{t('auth.signUp')}</ThemedText></Link>
          <Link href="/customer"><ThemedText type="link">{t('role.customer')}</ThemedText></Link>
          <Link href="/driver"><ThemedText type="link">{t('role.driver')}</ThemedText></Link>
        </View>

        <ThemedText type="small" themeColor="textSecondary">{t('welcome.devNotice')}</ThemedText>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: { flex: 1, padding: 16, gap: 16 },
  links: { gap: 4 },
});
