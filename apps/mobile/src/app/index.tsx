import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { LanguageSwitcher } from '@/components/language-switcher';
import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';

const SLIDES: { key: 's1' | 's2' | 's3'; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 's1', icon: 'cube' },
  { key: 's2', icon: 'shield-checkmark' },
  { key: 's3', icon: 'navigate' },
];

/** Onboarding for signed-out people: three swipeable slides, then sign up or sign in. */
export default function WelcomeScreen() {
  const { t } = useTranslation();
  const type = useTypeface();
  const { width, height } = useWindowDimensions();
  const listRef = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  const lastPage = SLIDES.length - 1;

  const goTo = (index: number) => {
    listRef.current?.scrollTo({ x: index * width, animated: true });
    setPage(index);
  };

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
      <CoralGlow width={width} height={height} />

      <SafeAreaView style={styles.safe}>
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <View style={styles.logo}>
              <Ionicons name="cube" size={17} color={Brand.navy} />
            </View>
            <Text style={[styles.brand, { fontFamily: type.displayMedium }]}>{t('app.name')}</Text>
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
          {SLIDES.map((slide) => (
            <View key={slide.key} style={[styles.slide, { width }]}>
              <View style={styles.artCircle}>
                <Ionicons name={slide.icon} size={56} color={Brand.navy} />
              </View>
              <View style={styles.slideText}>
                <Text style={[styles.slideTitle, { fontFamily: type.display }]}>{t(`onboarding.${slide.key}Title`)}</Text>
                <Text style={[styles.slideBody, { fontFamily: type.body }]}>{t(`onboarding.${slide.key}Body`)}</Text>
              </View>
            </View>
          ))}
        </ScrollView>

        <View style={styles.bottom}>
          <View style={styles.dotsRow}>
            <View style={styles.dots} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: SLIDES.length, now: page + 1 }}>
              {SLIDES.map((slide, index) => (
                <View key={slide.key} style={[styles.dot, index === page ? styles.dotActive : styles.dotIdle]} />
              ))}
            </View>
            {page < lastPage && (
              <Pressable accessibilityRole="button" hitSlop={10} onPress={() => goTo(lastPage)}>
                <Text style={[styles.skip, { fontFamily: type.bodyMedium }]}>{t('onboarding.skip')}</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.actions}>
            {page < lastPage ? (
              <Button label={t('onboarding.next')} icon="arrow-forward" onPress={() => goTo(page + 1)} />
            ) : (
              <Button label={t('onboarding.getStarted')} icon="arrow-forward" onPress={() => router.push('/sign-up')} />
            )}
            <Button label={t('onboarding.haveAccount')} variant="ghost" size="md" onDark onPress={() => router.push('/sign-in')} />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

/** Still, soft coral light at the bottom centre: stacked translucent circles, so no visible edge. */
function CoralGlow({ width, height }: { width: number; height: number }) {
  const largest = width * 1.5;
  const rings = 14;
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', width: largest, height: largest, left: (width - largest) / 2, top: height - largest * 0.38 }}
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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Brand.navy },
  safe: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 8, minHeight: 44 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 34, height: 34, borderRadius: 10, backgroundColor: Brand.coral, alignItems: 'center', justifyContent: 'center' },
  brand: { color: Brand.cream, fontSize: 17, letterSpacing: -0.3 },
  pager: { flexGrow: 1 },
  slide: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28, gap: 36 },
  artCircle: { width: 128, height: 128, borderRadius: 40, backgroundColor: Brand.coral, alignItems: 'center', justifyContent: 'center' },
  slideText: { gap: 14, alignItems: 'center' },
  slideTitle: { color: Brand.cream, fontSize: 32, lineHeight: 38, letterSpacing: -0.8, textAlign: 'center' },
  slideBody: { color: 'rgba(244,237,224,0.75)', fontSize: 16, lineHeight: 24, textAlign: 'center', maxWidth: 340 },
  bottom: { paddingHorizontal: 22, paddingBottom: 12, gap: 20 },
  dotsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24 },
  dots: { flexDirection: 'row', gap: 8 },
  dot: { height: 8, borderRadius: 4, backgroundColor: Brand.coral },
  dotActive: { width: 28 },
  dotIdle: { width: 8, opacity: 0.35 },
  skip: { color: 'rgba(244,237,224,0.75)', fontSize: 15 },
  actions: { gap: 6 },
});
