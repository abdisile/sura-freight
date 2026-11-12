import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';

/**
 * Brand splash shown while the app checks who is signed in. Same navy as the native splash
 * screen, so the hand-over is invisible; it fades out quickly once the app is `ready`.
 */
export function AnimatedSplash({ ready }: { ready: boolean }) {
  const { t } = useTranslation();
  const type = useTypeface();
  const [gone, setGone] = useState(false);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!ready) return;
    opacity.value = withTiming(0, { duration: 250 }, (finished) => {
      if (finished) runOnJS(setGone)(true);
    });
  }, [ready, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  if (gone) return null;

  return (
    <Animated.View pointerEvents={ready ? 'none' : 'auto'} style={[StyleSheet.absoluteFill, styles.layer, style]}>
      <View style={styles.center}>
        <View style={styles.mark}>
          <Ionicons name="cube" size={38} color={Brand.navy} />
        </View>
        <Text style={[styles.word, { fontFamily: type.display }]}>{t('app.name')}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  layer: { backgroundColor: Brand.navy, zIndex: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
  mark: { width: 84, height: 84, borderRadius: 26, backgroundColor: Brand.coral, alignItems: 'center', justifyContent: 'center' },
  word: { color: Brand.cream, fontSize: 26, letterSpacing: -0.6 },
});
