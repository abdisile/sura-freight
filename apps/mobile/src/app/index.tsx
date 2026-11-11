import { Link, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LANGUAGE_NAMES, LANGUAGES } from '@freight/shared';

import { Brand } from '@/constants/theme';

const SANS = 'NotoSansEthiopic_400Regular';
const SANS_BOLD = 'NotoSansEthiopic_600SemiBold';

/** Welcome screen in the brand style of the website hero (navy, white, hot pink). */
export default function WelcomeScreen() {
  const { t, i18n } = useTranslation();

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.topRow}>
            <View style={styles.logo}>
              <Text style={styles.logoText}>FE</Text>
            </View>
            <Text style={styles.brand}>{t('app.name')}</Text>
          </View>

          <View accessibilityRole="radiogroup" accessibilityLabel={t('language.label')} style={styles.languages}>
            {LANGUAGES.map((code) => {
              const selected = i18n.language === code;
              return (
                <Pressable
                  key={code}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => i18n.changeLanguage(code)}
                  style={[styles.langChip, selected && styles.langChipSelected]}
                >
                  <Text style={[styles.langText, selected && styles.langTextSelected]}>{LANGUAGE_NAMES[code]}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.badge}>
            <Text style={styles.badgeText}>{t('landing.hero.badge')}</Text>
          </View>

          <Text style={styles.title}>
            {t('landing.hero.title1')} <Text style={styles.titleAccent}>{t('landing.hero.title2')}</Text>
          </Text>
          <Text style={styles.subtitle}>{t('landing.hero.subtitle')}</Text>

          <View style={styles.actions}>
            <PillLink href="/sign-up" label={t('landing.hero.ctaPrimary')} variant="pink" />
            <PillLink href="/sign-up" label={t('landing.hero.ctaSecondary')} variant="ghost" />
            <Link href="/sign-in" style={styles.signIn}>
              <Text style={styles.signInText}>{t('auth.signIn')}</Text>
            </Link>
          </View>

          <Text style={styles.note}>{t('landing.hero.note')}</Text>

          {/* Development navigation to placeholder areas; replaced by sign-in and role routing in M3. */}
          <View style={styles.devLinks}>
            <Link href="/customer"><Text style={styles.devLink}>{t('role.customer')}</Text></Link>
            <Link href="/driver"><Text style={styles.devLink}>{t('role.driver')}</Text></Link>
          </View>
          <Text style={styles.devNotice}>{t('welcome.devNotice')}</Text>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function PillLink({ href, label, variant }: { href: Href; label: string; variant: 'pink' | 'ghost' }) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" style={[styles.pill, variant === 'pink' ? styles.pillPink : styles.pillGhost]}>
        {/* Navy on pink: white on #FF3D8B fails WCAG AA contrast. */}
        <Text style={[styles.pillText, { color: variant === 'pink' ? Brand.navy : Brand.white }]}>{label}</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Brand.navy },
  safe: { flex: 1 },
  content: { padding: 20, paddingBottom: 40, gap: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 34, height: 34, borderRadius: 9, backgroundColor: Brand.pink, alignItems: 'center', justifyContent: 'center' },
  logoText: { color: Brand.navy, fontFamily: SANS_BOLD, fontSize: 14 },
  brand: { color: Brand.white, fontFamily: SANS_BOLD, fontSize: 17 },
  languages: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  langChip: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  langChipSelected: { backgroundColor: Brand.white, borderColor: Brand.white },
  langText: { color: 'rgba(255,255,255,0.8)', fontFamily: SANS, fontSize: 13 },
  langTextSelected: { color: Brand.navy, fontFamily: SANS_BOLD },
  badge: { alignSelf: 'flex-start', borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', backgroundColor: 'rgba(255,255,255,0.06)', paddingHorizontal: 12, paddingVertical: 5, marginTop: 12 },
  badgeText: { color: 'rgba(255,255,255,0.85)', fontFamily: SANS, fontSize: 12 },
  title: { color: Brand.white, fontFamily: SANS_BOLD, fontSize: 38, lineHeight: 44, letterSpacing: -0.5 },
  // Serif italic accent like the website (system serif; Ethiopic falls back to the bundled font).
  titleAccent: { fontFamily: 'serif', fontStyle: 'italic', fontWeight: '400' },
  subtitle: { color: 'rgba(255,255,255,0.75)', fontFamily: SANS, fontSize: 16, lineHeight: 24 },
  actions: { gap: 12, marginTop: 4 },
  pill: { borderRadius: 999, paddingVertical: 15, alignItems: 'center' },
  pillPink: { backgroundColor: Brand.pink },
  pillGhost: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  pillText: { fontFamily: SANS_BOLD, fontSize: 16 },
  signIn: { alignSelf: 'center', paddingVertical: 8 },
  signInText: { color: Brand.white, fontFamily: SANS_BOLD, fontSize: 15, textDecorationLine: 'underline' },
  note: { color: 'rgba(255,255,255,0.55)', fontFamily: SANS, fontSize: 13, textAlign: 'center' },
  devLinks: { flexDirection: 'row', gap: 20, justifyContent: 'center', marginTop: 16 },
  devLink: { color: 'rgba(255,255,255,0.6)', fontFamily: SANS, fontSize: 13, textDecorationLine: 'underline' },
  devNotice: { color: 'rgba(255,255,255,0.45)', fontFamily: SANS, fontSize: 12, textAlign: 'center' },
});
