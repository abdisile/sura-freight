import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { LanguageSwitcher } from '@/components/language-switcher';
import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';

/** One spring-in step of the staggered entrance. */
const enter = (index: number) => FadeInDown.delay(80 + index * 90).duration(600).springify().damping(18);

/** Welcome screen in the brand style of the website (navy, cream, coral). */
export default function WelcomeScreen() {
  const { t } = useTranslation();
  const type = useTypeface();

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <LinearGradient colors={['#2A3B66', Brand.navy, '#0E1830']} locations={[0, 0.42, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Glow />

      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Animated.View entering={FadeIn.duration(500)} style={styles.topRow}>
            <View style={styles.brandRow}>
              <View style={styles.logo}>
                <Ionicons name="cube" size={18} color={Brand.navy} />
              </View>
              <Text style={[styles.brand, { fontFamily: type.displayMedium }]}>{t('app.name')}</Text>
            </View>
          </Animated.View>

          <Animated.View entering={enter(0)}>
            <LanguageSwitcher onDark />
          </Animated.View>

          <Animated.View entering={enter(1)} style={styles.badge}>
            <PulseDot />
            <Text style={[styles.badgeText, { fontFamily: type.bodyMedium }]}>{t('landing.hero.badge')}</Text>
          </Animated.View>

          <Animated.Text entering={enter(2)} style={[styles.title, { fontFamily: type.display }]}>
            {t('landing.hero.title1')}{' '}
            <Text style={[styles.titleAccent, { fontFamily: type.accent }]}>{t('landing.hero.title2')}</Text>
          </Animated.Text>

          <Animated.Text entering={enter(3)} style={[styles.subtitle, { fontFamily: type.body }]}>
            {t('landing.hero.subtitle')}
          </Animated.Text>

          <Animated.View entering={enter(4)}>
            <RouteCard />
          </Animated.View>

          <Animated.View entering={FadeInUp.delay(560).duration(600).springify().damping(18)} style={styles.actions}>
            {/* Both lead to sign-up; the role choice is part of the sign-up form (M3). */}
            <Button label={t('landing.hero.ctaPrimary')} icon="arrow-forward" onPress={() => router.push('/sign-up')} />
            <Button label={t('landing.hero.ctaSecondary')} variant="outline" onDark onPress={() => router.push('/sign-up')} />
            <Button label={t('auth.signIn')} variant="ghost" size="md" onDark onPress={() => router.push('/sign-in')} />
          </Animated.View>

          <Animated.View entering={FadeIn.delay(800).duration(600)} style={styles.footer}>
            <Text style={[styles.note, { fontFamily: type.body }]}>{t('landing.hero.note')}</Text>
            {/* Development navigation to placeholder areas; replaced by sign-in and role routing in M3. */}
            <View style={styles.devLinks}>
              <Link href="/customer"><Text style={[styles.devLink, { fontFamily: type.bodyMedium }]}>{t('role.customer')}</Text></Link>
              <Link href="/driver"><Text style={[styles.devLink, { fontFamily: type.bodyMedium }]}>{t('role.driver')}</Text></Link>
            </View>
            <Text style={[styles.devNotice, { fontFamily: type.body }]}>{t('welcome.devNotice')}</Text>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

/** Slow-breathing coral glow in the top-left corner, behind the content. */
function Glow() {
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const breath = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    breath.value = withRepeat(withTiming(1, { duration: 6000, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [breath, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: 0.35 + breath.value * 0.3 }));

  // A diagonal coral-to-transparent gradient gives a soft glow without needing blur. The box is
  // larger than the screen and the colour has fully faded long before the box ends, so no edge
  // of the box is ever visible.
  const size = Math.max(width, height) * 1.2;
  return (
    <Animated.View pointerEvents="none" style={[styles.glow, { width: size, height: size }, style]}>
      <LinearGradient
        colors={['rgba(255,107,91,0.9)', 'rgba(255,107,91,0.3)', 'rgba(255,107,91,0)']}
        locations={[0, 0.12, 0.28]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

/** coral dot with an expanding ring. */
function PulseDot({ size = 8 }: { size?: number }) {
  const reduced = useReducedMotion();
  const ring = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    ring.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.cubic) }), -1, false);
  }, [ring, reduced]);
  const ringStyle = useAnimatedStyle(() => ({ opacity: 0.7 * (1 - ring.value), transform: [{ scale: 1 + ring.value * 2.2 }] }));
  const dot = { width: size, height: size, borderRadius: size / 2, backgroundColor: Brand.coral };
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[dot, StyleSheet.absoluteFill, ringStyle]} />
      <View style={dot} />
    </View>
  );
}

/** Example booking card with a marker travelling along the route. Labelled as an example, never live data. */
function RouteCard() {
  const { t } = useTranslation();
  const type = useTypeface();
  const reduced = useReducedMotion();
  const travel = useSharedValue(reduced ? 0.7 : 0);

  useEffect(() => {
    if (reduced) return;
    travel.value = withDelay(
      900,
      withRepeat(
        withSequence(
          withTiming(0.72, { duration: 3600, easing: Easing.inOut(Easing.cubic) }),
          withDelay(1600, withTiming(0, { duration: 900, easing: Easing.inOut(Easing.cubic) })),
        ),
        -1,
      ),
    );
  }, [travel, reduced]);

  const marker = useAnimatedStyle(() => ({ left: `${travel.value * 100}%` }));
  const progress = useAnimatedStyle(() => ({ width: `${travel.value * 100}%` }));

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={[styles.cardRef, { fontFamily: type.bodyMedium }]}>FE-2611-00042-K</Text>
        <View style={styles.exampleTag}>
          <Text style={[styles.exampleText, { fontFamily: type.bodyBold }]}>{t('landing.mock.example')}</Text>
        </View>
      </View>
      <Text style={[styles.cardRoute, { fontFamily: type.displayMedium }]}>{t('landing.mock.route')}</Text>

      <View style={styles.track}>
        <View style={styles.trackLine} />
        <Animated.View style={[styles.trackFill, progress]} />
        <View style={[styles.stop, styles.stopStart]} />
        <View style={[styles.stop, styles.stopEnd]} />
        <Animated.View style={[styles.marker, marker]}>
          <PulseDot size={12} />
        </Animated.View>
      </View>

      <View style={styles.cardFooter}>
        <View>
          <Text style={[styles.cardLabel, { fontFamily: type.body }]}>{t('landing.mock.total')}</Text>
          <Text style={[styles.cardAmount, { fontFamily: type.display }]}>{t('landing.mock.amount')}</Text>
        </View>
        <View style={styles.statusPill}>
          <Text style={[styles.statusText, { fontFamily: type.bodyBold }]}>{t('landing.mock.inTransit')}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Brand.navy },
  safe: { flex: 1 },
  content: { padding: 22, paddingBottom: 36, gap: 20 },
  glow: { position: 'absolute', top: 0, left: 0 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 36, height: 36, borderRadius: 11, backgroundColor: Brand.coral, alignItems: 'center', justifyContent: 'center' },
  brand: { color: Brand.cream, fontSize: 18, letterSpacing: -0.3 },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', backgroundColor: 'rgba(255,255,255,0.07)', paddingHorizontal: 14, paddingVertical: 7, marginTop: 6 },
  badgeText: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, flexShrink: 1 },
  title: { color: Brand.cream, fontSize: 42, lineHeight: 46, letterSpacing: -1.2 },
  titleAccent: { color: Brand.coral, letterSpacing: -0.5 },
  subtitle: { color: 'rgba(255,255,255,0.72)', fontSize: 16, lineHeight: 25 },
  actions: { gap: 12, marginTop: 4 },
  footer: { gap: 10, alignItems: 'center', marginTop: 4 },
  note: { color: 'rgba(255,255,255,0.5)', fontSize: 13, textAlign: 'center' },
  devLinks: { flexDirection: 'row', gap: 22 },
  devLink: { color: 'rgba(255,255,255,0.65)', fontSize: 13, textDecorationLine: 'underline' },
  devNotice: { color: 'rgba(255,255,255,0.4)', fontSize: 12, textAlign: 'center' },

  card: { borderRadius: 26, padding: 20, gap: 12, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardRef: { color: 'rgba(255,255,255,0.7)', fontSize: 12.5, letterSpacing: 0.4 },
  exampleTag: { backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  exampleText: { color: 'rgba(255,255,255,0.85)', fontSize: 10.5, letterSpacing: 0.6, textTransform: 'uppercase' },
  cardRoute: { color: Brand.cream, fontSize: 21, letterSpacing: -0.4 },
  track: { height: 28, justifyContent: 'center', marginHorizontal: 6 },
  trackLine: { position: 'absolute', left: 0, right: 0, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)' },
  trackFill: { position: 'absolute', left: 0, height: 3, borderRadius: 2, backgroundColor: Brand.coral },
  stop: { position: 'absolute', width: 12, height: 12, borderRadius: 6, marginLeft: -6 },
  stopStart: { left: 0, backgroundColor: Brand.cream },
  stopEnd: { left: '100%', borderWidth: 2.5, borderColor: Brand.cream, backgroundColor: Brand.navy },
  marker: { position: 'absolute', marginLeft: -6 },
  cardFooter: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  cardLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },
  cardAmount: { color: Brand.cream, fontSize: 26, letterSpacing: -0.6 },
  statusPill: { backgroundColor: Brand.coral, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  statusText: { color: Brand.navy, fontSize: 12 },
});
