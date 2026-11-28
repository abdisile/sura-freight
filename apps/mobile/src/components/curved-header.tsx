import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { DeepGradient, HeroGradient } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

const WAVE = 34;

/**
 * The green curved header (docs/DESIGN.md): gradient, two faint circles, and a soft wave as the
 * bottom edge, drawn in the page colour so the content below seems to flow out of it.
 */
export function CurvedHeader({
  children,
  deep = false,
  style,
}: {
  children: ReactNode;
  /** Darker gradient, for the splash-like welcome and auth screens. */
  deep?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  return (
    <View style={[{ paddingTop: insets.top + 10 }, style]}>
      <LinearGradient colors={deep ? DeepGradient : HeroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[styles.circle, styles.circleA]} />
      <View pointerEvents="none" style={[styles.circle, styles.circleB]} />
      <View style={styles.inner}>{children}</View>
      <Svg pointerEvents="none" width={width} height={WAVE} viewBox={`0 0 ${width} ${WAVE}`} style={styles.wave}>
        <Path
          d={`M0 ${WAVE} L0 ${WAVE * 0.55} C ${width * 0.22} ${WAVE * 0.05}, ${width * 0.5} ${WAVE * 0.95}, ${width * 0.74} ${WAVE * 0.35} S ${width * 0.95} ${WAVE * 0.15}, ${width} ${WAVE * 0.3} L ${width} ${WAVE} Z`}
          fill={theme.background}
        />
      </Svg>
    </View>
  );
}

/** Back button for green headers: a translucent white circle. */
export function HeaderBack({ fallback = '/' }: { fallback?: string }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('mobile.back')}
      hitSlop={10}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))}
      style={({ pressed }) => [styles.round, { opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
    </Pressable>
  );
}

/** Title block for green headers. */
export function HeaderTitle({ title, subtitle, eyebrow }: { title: string; subtitle?: string; eyebrow?: string }) {
  const type = useTypeface();
  return (
    <Animated.View entering={FadeInDown.duration(380).reduceMotion(ReduceMotion.System)} style={styles.titleBlock}>
      {eyebrow ? <Text style={[styles.eyebrow, { fontFamily: type.bodyMedium }]}>{eyebrow}</Text> : null}
      <Text accessibilityRole="header" style={[styles.title, { fontFamily: type.heading }]}>
        {title}
      </Text>
      {subtitle ? <Text style={[styles.subtitle, { fontFamily: type.body }]}>{subtitle}</Text> : null}
    </Animated.View>
  );
}

/**
 * A full screen with the curved header scrolling along with the content. The first child is pulled up
 * over the wave (overlap), like the cards in the reference design.
 */
export function Screen({
  title,
  subtitle,
  eyebrow,
  back = false,
  fallback,
  right,
  headerExtra,
  children,
  overlap = 26,
  refreshing,
  onRefresh,
  contentStyle,
  deep,
}: {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  back?: boolean;
  fallback?: string;
  right?: ReactNode;
  /** Anything under the title inside the green area (search field, summary). */
  headerExtra?: ReactNode;
  children: ReactNode;
  overlap?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  deep?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor="#FFFFFF" colors={[theme.primary]} /> : undefined
        }
      >
        <CurvedHeader deep={deep}>
          <View style={styles.topRow}>
            {back ? <HeaderBack fallback={fallback} /> : <View />}
            <View style={styles.right}>{right}</View>
          </View>
          {title ? <HeaderTitle title={title} subtitle={subtitle} eyebrow={eyebrow} /> : null}
          {headerExtra}
          <View style={{ height: overlap }} />
        </CurvedHeader>
        <View style={[styles.content, { marginTop: -overlap }, contentStyle]}>{children}</View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inner: { paddingHorizontal: 20, paddingBottom: WAVE + 6, gap: 14 },
  wave: { position: 'absolute', left: 0, bottom: -1 },
  circle: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)' },
  circleA: { width: 220, height: 220, top: -70, right: -60 },
  circleB: { width: 140, height: 140, top: 90, left: -60, backgroundColor: 'rgba(255,255,255,0.06)' },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 42 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleBlock: { gap: 6 },
  eyebrow: { color: 'rgba(255,255,255,0.8)', fontSize: 13, letterSpacing: 0.3 },
  title: { color: '#FFFFFF', fontSize: 28, lineHeight: 36, letterSpacing: -0.4 },
  subtitle: { color: 'rgba(255,255,255,0.86)', fontSize: 15, lineHeight: 22 },
  content: { paddingHorizontal: 20, gap: 16 },
});
