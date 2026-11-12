import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeInDown,
  interpolate,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { LanguageSwitcher } from '@/components/language-switcher';
import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { selectionFeedback } from '@/lib/haptics';

const SLIDES: { key: 's1' | 's2' | 's3'; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 's1', icon: 'cube' },
  { key: 's2', icon: 'shield-checkmark' },
  { key: 's3', icon: 'navigate' },
];

/** Onboarding for signed-out people: three swipeable slides, then sign up or sign in. */
export default function WelcomeScreen() {
  const { t } = useTranslation();
  const type = useTypeface();
  const { width } = useWindowDimensions();
  const scrollX = useSharedValue(0);
  const listRef = useAnimatedRef<Animated.ScrollView>();
  const [page, setPage] = useState(0);
  const lastPage = SLIDES.length - 1;

  const onScroll = useAnimatedScrollHandler((event) => {
    scrollX.value = event.contentOffset.x;
  });

  const goTo = (index: number) => listRef.current?.scrollTo({ x: index * width, animated: true });

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <LinearGradient
        colors={['#22335C', Brand.navy, '#0E1830']}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.6, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <RisingGlow />

      <SafeAreaView style={styles.safe}>
        <Animated.View entering={FadeIn.duration(500)} style={styles.topRow}>
          <View style={styles.brandRow}>
            <View style={styles.logo}>
              <Ionicons name="cube" size={17} color={Brand.navy} />
            </View>
            <Text style={[styles.brand, { fontFamily: type.displayMedium }]}>{t('app.name')}</Text>
          </View>
          {page < lastPage && (
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => goTo(lastPage)}>
              <Text style={[styles.skip, { fontFamily: type.bodyMedium }]}>{t('onboarding.skip')}</Text>
            </Pressable>
          )}
        </Animated.View>

        <Animated.View entering={FadeIn.delay(150).duration(500)} style={styles.languages}>
          <LanguageSwitcher onDark />
        </Animated.View>

        <Animated.ScrollView
          ref={listRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onMomentumScrollEnd={(event) => {
            const next = Math.round(event.nativeEvent.contentOffset.x / width);
            if (next !== page) selectionFeedback();
            setPage(next);
          }}
          style={styles.pager}
        >
          {SLIDES.map((slide, index) => (
            <Slide key={slide.key} index={index} width={width} scrollX={scrollX} icon={slide.icon}>
              <Text style={[styles.slideTitle, { fontFamily: type.display }]}>{t(`onboarding.${slide.key}Title`)}</Text>
              <Text style={[styles.slideBody, { fontFamily: type.body }]}>{t(`onboarding.${slide.key}Body`)}</Text>
            </Slide>
          ))}
        </Animated.ScrollView>

        <View style={styles.bottom}>
          <View style={styles.dots} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: SLIDES.length, now: page + 1 }}>
            {SLIDES.map((slide, index) => (
              <Dot key={slide.key} index={index} width={width} scrollX={scrollX} />
            ))}
          </View>

          <Animated.View entering={FadeInDown.delay(300).duration(600).springify().damping(18)} style={styles.actions}>
            {page < lastPage ? (
              <Button label={t('onboarding.next')} icon="arrow-forward" onPress={() => goTo(page + 1)} />
            ) : (
              <Button label={t('onboarding.getStarted')} icon="arrow-forward" onPress={() => router.push('/sign-up')} />
            )}
            <Button label={t('onboarding.haveAccount')} variant="ghost" size="md" onDark onPress={() => router.push('/sign-in')} />
          </Animated.View>
        </View>
      </SafeAreaView>
    </View>
  );
}

/** One page: an illustration that parallaxes and fades with the swipe, then title and text. */
function Slide({
  index,
  width,
  scrollX,
  icon,
  children,
}: {
  index: number;
  width: number;
  scrollX: SharedValue<number>;
  icon: keyof typeof Ionicons.glyphMap;
  children: React.ReactNode;
}) {
  const range = [(index - 1) * width, index * width, (index + 1) * width];
  const art = useAnimatedStyle(() => ({
    opacity: interpolate(scrollX.value, range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [
      { translateX: interpolate(scrollX.value, range, [width * 0.35, 0, -width * 0.35], Extrapolation.CLAMP) },
      { scale: interpolate(scrollX.value, range, [0.7, 1, 0.7], Extrapolation.CLAMP) },
    ],
  }));
  const text = useAnimatedStyle(() => ({
    opacity: interpolate(scrollX.value, range, [0, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(scrollX.value, range, [24, 0, 24], Extrapolation.CLAMP) }],
  }));
  return (
    <View style={[styles.slide, { width }]}>
      <Animated.View style={[styles.artWrap, art]}>
        <Orbit />
        <View style={styles.artCircle}>
          <Ionicons name={icon} size={56} color={Brand.navy} />
        </View>
      </Animated.View>
      <Animated.View style={[styles.slideText, text]}>{children}</Animated.View>
    </View>
  );
}

/** Slowly turning dashed ring around each illustration. */
function Orbit() {
  const reduced = useReducedMotion();
  const turn = useSharedValue(0);
  const started = useRef(false);
  useEffect(() => {
    if (reduced || started.current) return;
    started.current = true;
    turn.value = withRepeat(withTiming(1, { duration: 16000, easing: Easing.linear }), -1, false);
  }, [turn, reduced]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  return (
    <Animated.View style={[styles.orbit, style]}>
      <View style={[styles.orbitDot, { top: -5, left: '50%' }]} />
      <View style={[styles.orbitDot, styles.orbitDotSmall, { bottom: 18, right: 6 }]} />
    </Animated.View>
  );
}

/** Pagination dot that stretches into a pill for the current page. */
function Dot({ index, width, scrollX }: { index: number; width: number; scrollX: SharedValue<number> }) {
  const range = [(index - 1) * width, index * width, (index + 1) * width];
  const style = useAnimatedStyle(() => ({
    width: interpolate(scrollX.value, range, [8, 28, 8], Extrapolation.CLAMP),
    opacity: interpolate(scrollX.value, range, [0.35, 1, 0.35], Extrapolation.CLAMP),
  }));
  return <Animated.View style={[styles.dot, style]} />;
}

/**
 * Soft coral light rising from the bottom centre, like the website hero. Built from stacked
 * translucent circles (a fake radial gradient), so it has no visible edge and needs no blur.
 */
function RisingGlow() {
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const rise = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    rise.value = withRepeat(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [rise, reduced]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.75 + rise.value * 0.25,
    transform: [{ translateY: -rise.value * height * 0.1 }, { scale: 1 + rise.value * 0.08 }],
  }));
  const largest = width * 1.5;
  const rings = 14;
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: largest, height: largest, left: (width - largest) / 2, top: height - largest * 0.38 }, style]}
    >
      {Array.from({ length: rings }, (_, i) => {
        const size = largest * (1 - i / rings);
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              width: size,
              height: size,
              left: (largest - size) / 2,
              top: (largest - size) / 2,
              borderRadius: size / 2,
              backgroundColor: Brand.coral,
              opacity: 0.045,
            }}
          />
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Brand.navy },
  safe: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 8, minHeight: 44 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 34, height: 34, borderRadius: 10, backgroundColor: Brand.coral, alignItems: 'center', justifyContent: 'center' },
  brand: { color: Brand.cream, fontSize: 17, letterSpacing: -0.3 },
  skip: { color: 'rgba(244,237,224,0.75)', fontSize: 15 },
  languages: { paddingHorizontal: 22, paddingTop: 14 },
  pager: { flexGrow: 1 },
  slide: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28, gap: 36 },
  artWrap: { width: 200, height: 200, alignItems: 'center', justifyContent: 'center' },
  orbit: { position: 'absolute', width: 200, height: 200, borderRadius: 100, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(244,237,224,0.25)' },
  orbitDot: { position: 'absolute', width: 10, height: 10, marginLeft: -5, borderRadius: 5, backgroundColor: Brand.coral },
  orbitDotSmall: { width: 7, height: 7, borderRadius: 4, backgroundColor: Brand.cream, opacity: 0.7 },
  artCircle: { width: 128, height: 128, borderRadius: 40, backgroundColor: Brand.coral, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-6deg' }] },
  slideText: { gap: 14, alignItems: 'center' },
  slideTitle: { color: Brand.cream, fontSize: 32, lineHeight: 38, letterSpacing: -0.8, textAlign: 'center' },
  slideBody: { color: 'rgba(244,237,224,0.75)', fontSize: 16, lineHeight: 24, textAlign: 'center', maxWidth: 340 },
  bottom: { paddingHorizontal: 22, paddingBottom: 12, gap: 22 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { height: 8, borderRadius: 4, backgroundColor: Brand.coral },
  actions: { gap: 6 },
});
