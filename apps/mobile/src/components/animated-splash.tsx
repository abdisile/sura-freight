import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';

/**
 * Brand splash that takes over from the native splash screen (same navy background, so the
 * hand-off is invisible): the coral mark springs in, the name rises, then the whole layer
 * fades away once the app is `ready` and has been shown for at least a moment.
 */
export function AnimatedSplash({ ready }: { ready: boolean }) {
  const { t } = useTranslation();
  const type = useTypeface();
  const reduced = useReducedMotion();
  const [gone, setGone] = useState(false);

  const mark = useSharedValue(reduced ? 1 : 0);
  const word = useSharedValue(reduced ? 1 : 0);
  const ring = useSharedValue(0);
  const layer = useSharedValue(1);
  const [introDone, setIntroDone] = useState(reduced);

  useEffect(() => {
    if (reduced) return;
    mark.value = withSpring(1, { damping: 11, stiffness: 140 });
    ring.value = withDelay(250, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
    word.value = withDelay(220, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }, () => runOnJS(setIntroDone)(true)));
  }, [mark, ring, word, reduced]);

  useEffect(() => {
    if (!ready || !introDone) return;
    layer.value = withDelay(
      reduced ? 0 : 250,
      withSequence(withTiming(1, { duration: 0 }), withTiming(0, { duration: reduced ? 150 : 420 }, (finished) => {
        if (finished) runOnJS(setGone)(true);
      })),
    );
  }, [ready, introDone, layer, reduced]);

  const layerStyle = useAnimatedStyle(() => ({ opacity: layer.value }));
  const markStyle = useAnimatedStyle(() => ({
    opacity: mark.value,
    transform: [{ scale: 0.6 + mark.value * 0.4 }, { rotate: `${(1 - mark.value) * -12}deg` }],
  }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: (1 - ring.value) * 0.6, transform: [{ scale: 1 + ring.value * 1.4 }] }));
  const wordStyle = useAnimatedStyle(() => ({ opacity: word.value, transform: [{ translateY: (1 - word.value) * 14 }] }));

  if (gone) return null;

  return (
    <Animated.View pointerEvents={ready ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, styles.layer, layerStyle]}>
      <View style={styles.center}>
        <View style={styles.markWrap}>
          <Animated.View style={[styles.ring, ringStyle]} />
          <Animated.View style={[styles.mark, markStyle]}>
            <Ionicons name="cube" size={38} color={Brand.navy} />
          </Animated.View>
        </View>
        <Animated.View style={[styles.wordWrap, wordStyle]}>
          <Text style={[styles.word, { fontFamily: type.display }]}>{t('app.name')}</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: { backgroundColor: Brand.navy, zIndex: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22 },
  markWrap: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 84, height: 84, borderRadius: 26, borderWidth: 2, borderColor: Brand.coral },
  mark: { width: 84, height: 84, borderRadius: 26, backgroundColor: Brand.coral, alignItems: 'center', justifyContent: 'center' },
  wordWrap: { alignItems: 'center' },
  word: { color: Brand.cream, fontSize: 26, letterSpacing: -0.6 },
});
