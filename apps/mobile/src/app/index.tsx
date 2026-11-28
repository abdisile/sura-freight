import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { BrandMark } from '@/components/brand-mark';
import { Button } from '@/components/button';
import { LanguageSwitcher } from '@/components/language-switcher';
import { cardShadow, HeroGradient, Palette } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

type Glyph = keyof typeof MaterialCommunityIcons.glyphMap;
const SLIDES: { key: 's1' | 's2' | 's3'; main: Glyph; around: [Glyph, Glyph, Glyph, Glyph] }[] = [
  { key: 's1', main: 'package-variant-closed', around: ['map-marker', 'calendar-check', 'truck-fast', 'weight-kilogram'] },
  { key: 's2', main: 'shield-check', around: ['card-account-details', 'cash-check', 'account-check', 'lock'] },
  { key: 's3', main: 'map-marker-radius', around: ['truck-fast', 'clock-outline', 'bell-ring', 'check-decagram'] },
];

/** Onboarding for signed-out people (docs/DESIGN.md): curved green hero with a floating illustration
 *  per slide, the message below, then sign up or sign in. */
export default function WelcomeScreen() {
  const { t } = useTranslation();
  const type = useTypeface();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const listRef = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  const lastPage = SLIDES.length - 1;
  const heroHeight = Math.max(330, Math.min(height * 0.56, 470));

  const goTo = (index: number) => {
    listRef.current?.scrollTo({ x: index * width, animated: true });
    setPage(index);
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <View style={[styles.hero, { height: heroHeight }]}>
        <LinearGradient colors={HeroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={[styles.circle, { width: 260, height: 260, top: -90, right: -80 }]} />
        <View style={[styles.circle, { width: 160, height: 160, top: heroHeight * 0.45, left: -70 }]} />
        <Svg width={width} height={44} viewBox={`0 0 ${width} 44`} style={styles.wave} pointerEvents="none">
          <Path d={`M0 44 L0 20 C ${width * 0.3} 52, ${width * 0.62} -6, ${width} 22 L ${width} 44 Z`} fill={theme.background} />
        </Svg>
      </View>

      <View style={[styles.topRow, { paddingTop: insets.top + 8 }]}>
        <View style={styles.brandRow}>
          <BrandMark size={36} />
          <Text style={[styles.brand, { fontFamily: type.heading }]}>{t('app.name')}</Text>
        </View>
        <LanguageSwitcher onDark />
      </View>

      <ScrollView
        ref={listRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => setPage(Math.round(event.nativeEvent.contentOffset.x / width))}
        style={styles.pager}
      >
        {SLIDES.map((slide, index) => (
          <View key={slide.key} style={[styles.slide, { width }]}>
            <View style={[styles.art, { height: heroHeight - insets.top - 70 }]}>
              <Illustration main={slide.main} around={slide.around} active={index === page} />
            </View>
            <View style={styles.slideText}>
              <Text style={[styles.slideTitle, { color: theme.text, fontFamily: type.heading }]}>{t(`onboarding.${slide.key}Title`)}</Text>
              <Text style={[styles.slideBody, { color: theme.textSecondary, fontFamily: type.body }]}>{t(`onboarding.${slide.key}Body`)}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 14 }]}>
        <View style={styles.dotsRow}>
          <View style={styles.dots} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: SLIDES.length, now: page + 1 }}>
            {SLIDES.map((slide, index) => (
              <View
                key={slide.key}
                style={[styles.dot, { backgroundColor: theme.primary }, index === page ? styles.dotActive : styles.dotIdle]}
              />
            ))}
          </View>
          {page < lastPage && (
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => goTo(lastPage)}>
              <Text style={[styles.skip, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{t('onboarding.skip')}</Text>
            </Pressable>
          )}
        </View>
        {page < lastPage ? (
          <Button label={t('onboarding.next')} icon="arrow-forward" onPress={() => goTo(page + 1)} />
        ) : (
          <Button label={t('onboarding.getStarted')} icon="arrow-forward" onPress={() => router.push('/sign-up')} />
        )}
        <Button label={t('onboarding.haveAccount')} variant="outline" size="md" onPress={() => router.push('/sign-in')} />
      </View>
    </View>
  );
}

/** A big white disc with the slide's symbol and four small tiles floating around it. */
function Illustration({ main, around, active }: { main: Glyph; around: [Glyph, Glyph, Glyph, Glyph]; active: boolean }) {
  const theme = useTheme();
  const spots = [
    { top: '6%', left: '8%' },
    { top: '10%', right: '8%' },
    { bottom: '8%', left: '12%' },
    { bottom: '4%', right: '10%' },
  ] as const;
  return (
    <View style={styles.illustration}>
      {active && (
        <Animated.View entering={ZoomIn.duration(520).reduceMotion(ReduceMotion.System)} style={[styles.disc, cardShadow(theme)]}>
          <View style={[styles.discInner, { backgroundColor: theme.primaryFaint }]}>
            <MaterialCommunityIcons name={main} size={64} color={Palette.brand600} />
          </View>
        </Animated.View>
      )}
      {active &&
        around.map((glyph, i) => (
          <Animated.View key={glyph + i} entering={FadeInDown.delay(180 + i * 90).duration(420).reduceMotion(ReduceMotion.System)} style={[styles.spot, spots[i]]}>
            <Floating delay={i * 350}>
              <View style={[styles.mini, cardShadow(theme)]}>
                <MaterialCommunityIcons name={glyph} size={24} color={i % 2 ? Palette.sun : Palette.brand600} />
              </View>
            </Floating>
          </Animated.View>
        ))}
    </View>
  );
}

/** Gentle up-and-down drift (stops with reduced motion). */
function Floating({ children, delay }: { children: ReactNode; delay: number }) {
  const reduced = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    y.value = withDelay(
      delay,
      withRepeat(withSequence(withTiming(-8, { duration: 1600, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.sin) })), -1),
    );
  }, [delay, reduced, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hero: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  circle: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)' },
  wave: { position: 'absolute', left: 0, bottom: -1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, minHeight: 44 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brand: { color: '#FFFFFF', fontSize: 18, letterSpacing: -0.3 },
  pager: { flexGrow: 1 },
  slide: { flex: 1 },
  art: { alignItems: 'center', justifyContent: 'center' },
  illustration: { width: 280, height: 260, alignItems: 'center', justifyContent: 'center' },
  disc: { width: 170, height: 170, borderRadius: 85, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  discInner: { width: 128, height: 128, borderRadius: 64, alignItems: 'center', justifyContent: 'center' },
  spot: { position: 'absolute' },
  mini: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  slideText: { paddingHorizontal: 28, paddingTop: 34, gap: 12, alignItems: 'center' },
  slideTitle: { fontSize: 26, lineHeight: 34, letterSpacing: -0.4, textAlign: 'center' },
  slideBody: { fontSize: 15.5, lineHeight: 23, textAlign: 'center', maxWidth: 340 },
  bottom: { paddingHorizontal: 22, gap: 10 },
  dotsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24, marginBottom: 4 },
  dots: { flexDirection: 'row', gap: 8 },
  dot: { height: 8, borderRadius: 4 },
  dotActive: { width: 28 },
  dotIdle: { width: 8, opacity: 0.3 },
  skip: { fontSize: 15 },
});
