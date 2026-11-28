import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { BrandMark } from '@/components/brand-mark';
import { DeepGradient, Palette } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';

const MIN_SHOW_MS = 1600;

/**
 * Brand splash shown while the app checks who is signed in (docs/DESIGN.md). Starts on the same green
 * as the native splash, so the hand-over is invisible: the logo tile springs in inside soft pulsing
 * rings, a truck drives along a dashed road, the name rises, a lighter wave fills the bottom, and once
 * the app is ready the whole curtain lifts away. Reduced motion: no movement, a simple fade.
 */
export function AnimatedSplash({ ready }: { ready: boolean }) {
  const { t } = useTranslation();
  const type = useTypeface();
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [gone, setGone] = useState(false);
  const [minDone, setMinDone] = useState(false);

  const mark = useSharedValue(reduced ? 1 : 0.4);
  const ring = useSharedValue(0);
  const truck = useSharedValue(0);
  const curtain = useSharedValue(0);
  const fade = useSharedValue(1);

  useEffect(() => {
    const timer = setTimeout(() => setMinDone(true), reduced ? 300 : MIN_SHOW_MS);
    if (!reduced) {
      mark.value = withSpring(1, { damping: 11, stiffness: 140 });
      ring.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false);
      truck.value = withDelay(300, withRepeat(withSequence(withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.cubic) }), withTiming(0, { duration: 0 })), -1, false));
    }
    return () => clearTimeout(timer);
  }, [reduced, mark, ring, truck]);

  useEffect(() => {
    if (!ready || !minDone) return;
    const finish = (finished?: boolean) => {
      'worklet';
      if (finished) runOnJS(setGone)(true);
    };
    if (reduced) fade.value = withTiming(0, { duration: 220 }, finish);
    else curtain.value = withTiming(1, { duration: 620, easing: Easing.inOut(Easing.cubic) }, finish);
  }, [ready, minDone, reduced, curtain, fade]);

  const layer = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: -curtain.value * height }],
    borderBottomLeftRadius: curtain.value * 60,
    borderBottomRightRadius: curtain.value * 60,
  }));
  const markStyle = useAnimatedStyle(() => ({ transform: [{ scale: mark.value }, { rotate: `${(1 - mark.value) * -12}deg` }] }));
  const road = Math.min(width - 80, 280);
  const truckStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -road / 2 + truck.value * road }], opacity: truck.value < 0.05 ? truck.value * 20 : 1 }));

  if (gone) return null;

  return (
    <Animated.View pointerEvents={ready && minDone ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, styles.layer, layer]}>
      <LinearGradient colors={DeepGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />

      <View style={styles.center}>
        <View style={styles.markWrap}>
          <Ring progress={ring} offset={0} />
          <Ring progress={ring} offset={0.5} />
          <Animated.View style={markStyle}>
            <BrandMark size={96} />
          </Animated.View>
        </View>

        <Animated.Text
          entering={FadeInDown.delay(250).duration(500).reduceMotion(ReduceMotion.System)}
          style={[styles.word, { fontFamily: type.display }]}
        >
          {t('app.name')}
        </Animated.Text>
        <Animated.Text entering={FadeInDown.delay(450).duration(500).reduceMotion(ReduceMotion.System)} style={[styles.tagline, { fontFamily: type.body }]}>
          {t('app.tagline')}
        </Animated.Text>

        <Animated.View entering={FadeIn.delay(500).duration(400).reduceMotion(ReduceMotion.System)} style={[styles.road, { width: road }]}>
          <View style={styles.dashes}>
            {Array.from({ length: 14 }, (_, i) => (
              <View key={i} style={styles.dash} />
            ))}
          </View>
          {!reduced && (
            <Animated.View style={[styles.truck, truckStyle]}>
              <MaterialCommunityIcons name="truck-fast" size={26} color={Palette.sun} />
            </Animated.View>
          )}
        </Animated.View>
      </View>

      <Svg width={width} height={140} viewBox={`0 0 ${width} 140`} style={styles.wave} pointerEvents="none">
        <Path d={`M0 60 C ${width * 0.3} 10, ${width * 0.55} 110, ${width} 40 L ${width} 140 L 0 140 Z`} fill="rgba(255,255,255,0.07)" />
        <Path d={`M0 95 C ${width * 0.25} 55, ${width * 0.6} 135, ${width} 80 L ${width} 140 L 0 140 Z`} fill="rgba(255,255,255,0.08)" />
      </Svg>
      <Text style={[styles.footer, { fontFamily: type.bodyMedium }]}>{t('mobile.splash.footer')}</Text>
    </Animated.View>
  );
}

/** A soft ring that grows and fades around the logo, `offset` apart from its twin. */
function Ring({ progress, offset }: { progress: SharedValue<number>; offset: number }) {
  const style = useAnimatedStyle(() => {
    const p = (progress.value + offset) % 1;
    return { opacity: 0.35 * (1 - p), transform: [{ scale: 0.8 + p * 1.6 }] };
  });
  return <Animated.View style={[styles.ring, style]} />;
}

const styles = StyleSheet.create({
  layer: { zIndex: 100, overflow: 'hidden', backgroundColor: Palette.brand800 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 24 },
  markWrap: { width: 180, height: 180, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  ring: { position: 'absolute', width: 120, height: 120, borderRadius: 60, borderWidth: 2, borderColor: 'rgba(255,255,255,0.5)' },
  word: { color: '#FFFFFF', fontSize: 30, letterSpacing: -0.6, textAlign: 'center' },
  tagline: { color: 'rgba(255,255,255,0.82)', fontSize: 15, textAlign: 'center' },
  road: { height: 40, marginTop: 28, justifyContent: 'center', alignItems: 'center' },
  dashes: { flexDirection: 'row', gap: 8, position: 'absolute', bottom: 4 },
  dash: { width: 12, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)' },
  truck: { position: 'absolute', bottom: 8 },
  wave: { position: 'absolute', left: 0, bottom: 0 },
  footer: { position: 'absolute', bottom: 40, left: 0, right: 0, textAlign: 'center', color: 'rgba(255,255,255,0.6)', fontSize: 12.5, letterSpacing: 0.4 },
});
