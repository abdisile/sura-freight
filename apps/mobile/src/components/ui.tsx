// The app's building blocks (docs/DESIGN.md): cards, icon tiles, stat cards, status chips, section
// titles, empty states, menu rows, skeletons, and the press and entrance animations they share.
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeInDown,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { cardShadow, Radius, toneColors, toneOf, type Tone } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { tapFeedback } from '@/lib/haptics';

type IconName = keyof typeof Ionicons.glyphMap;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Fade + rise on first appearance, staggered by index (docs/DESIGN.md motion). */
export function Enter({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 10) * 60)
        .duration(420)
        .reduceMotion(ReduceMotion.System)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

/** A pressable that springs down slightly and taps the haptic engine. */
export function PressableScale({
  children,
  style,
  haptic = true,
  onPressIn,
  onPressOut,
  ...rest
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; haptic?: boolean; children: ReactNode }) {
  const pressed = useSharedValue(0);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: withSpring(1 - pressed.value * 0.03, { damping: 18, stiffness: 320 }) }] }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPressIn={(e) => {
        pressed.value = 1;
        if (haptic) tapFeedback();
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.value = 0;
        onPressOut?.(e);
      }}
      style={[style, animated]}
      {...rest}
    >
      {children}
    </AnimatedPressable>
  );
}

/** White rounded card with the soft green-tinted shadow. */
export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme), padded && styles.cardPad, style]}>
      {children}
    </View>
  );
}

/** Card title row: optional icon chip, title, optional right-hand node. */
export function CardTitle({ icon, title, right }: { icon?: IconName; title: string; right?: ReactNode }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={styles.cardTitleRow}>
      {icon ? (
        <View style={[styles.iconChip, { backgroundColor: theme.primaryFaint }]}>
          <Ionicons name={icon} size={18} color={theme.primary} />
        </View>
      ) : null}
      <Text style={[styles.cardTitle, { color: theme.text, fontFamily: type.heading }]} numberOfLines={2}>
        {title}
      </Text>
      {right}
    </View>
  );
}

/** Quick-action tile: icon in a soft green square, label below (the reference's category tiles). */
export function IconTile({ icon, label, onPress, badge }: { icon: IconName; label: string; onPress: () => void; badge?: number }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <PressableScale accessibilityLabel={label} onPress={onPress} style={styles.tile}>
      <View style={[styles.tileIcon, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
        <View style={[styles.tileInner, { backgroundColor: theme.primaryFaint }]}>
          <Ionicons name={icon} size={24} color={theme.primary} />
        </View>
        {badge ? (
          <View style={[styles.badge, { backgroundColor: theme.sun }]}>
            <Text style={[styles.badgeText, { color: theme.onSun, fontFamily: type.bodyBold }]}>{badge > 9 ? '9+' : badge}</Text>
          </View>
        ) : null}
      </View>
      <Text numberOfLines={2} style={[styles.tileLabel, { color: theme.text, fontFamily: type.bodyMedium }]}>
        {label}
      </Text>
    </PressableScale>
  );
}

/** Counts up from 0 the first time it shows (respects reduced motion). */
export function CountUp({ value, style, format }: { value: number; style?: StyleProp<import('react-native').TextStyle>; format?: (n: number) => string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    const start = Date.now();
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / 800);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);
  const n = reduced ? value : shown;
  return <Text style={style}>{format ? format(n) : n.toLocaleString()}</Text>;
}

/** Stat card: icon chip, big number, label (the reference's KPI cards). Numbers are real data only. */
export function StatCard({ icon, value, label, tone = 'moving', onPress }: { icon: IconName; value: number; label: string; tone?: Tone; onPress?: () => void }) {
  const theme = useTheme();
  const type = useTypeface();
  const colors = toneColors(tone, theme);
  const body = (
    <View style={[styles.stat, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
      <View style={[styles.iconChip, { backgroundColor: colors.bg }]}>
        <Ionicons name={icon} size={18} color={colors.fg} />
      </View>
      <CountUp value={value} style={[styles.statValue, { color: theme.text, fontFamily: type.heading }]} />
      <Text numberOfLines={2} style={[styles.statLabel, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>
        {label}
      </Text>
    </View>
  );
  return onPress ? (
    <PressableScale accessibilityLabel={`${label}: ${value}`} onPress={onPress} style={styles.flex1}>
      {body}
    </PressableScale>
  ) : (
    <View style={styles.flex1}>{body}</View>
  );
}

/** Coloured status pill with a dot; colour by who acts next (docs/DESIGN.md). */
export function StatusChip({ status, label, tone, onDark = false }: { status?: string; label: string; tone?: Tone; onDark?: boolean }) {
  const theme = useTheme();
  const type = useTypeface();
  const colors = onDark ? { fg: '#FFFFFF', bg: 'rgba(255,255,255,0.18)' } : toneColors(tone ?? toneOf(status ?? ''), theme);
  return (
    <View style={[styles.chip, { backgroundColor: colors.bg }]}>
      <View style={[styles.dot, { backgroundColor: colors.fg }]} />
      <Text numberOfLines={1} style={[styles.chipText, { color: colors.fg, fontFamily: type.bodyBold }]}>
        {label}
      </Text>
    </View>
  );
}

/** Section heading with an optional action link on the right. */
export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={styles.sectionRow}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.text, fontFamily: type.heading }]}>
        {title}
      </Text>
      {action && onAction ? (
        <Pressable accessibilityRole="link" hitSlop={8} onPress={onAction}>
          <Text style={[styles.sectionAction, { color: theme.primaryText, fontFamily: type.bodyBold }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Friendly empty state: icon in a soft circle, title, body, optional action. */
export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: ReactNode }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <Card style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.primaryFaint }]}>
        <Ionicons name={icon} size={30} color={theme.primary} />
      </View>
      <Text style={[styles.emptyTitle, { color: theme.text, fontFamily: type.heading }]}>{title}</Text>
      {body ? <Text style={[styles.emptyBody, { color: theme.textSecondary, fontFamily: type.body }]}>{body}</Text> : null}
      {action}
    </Card>
  );
}

/** A row in a menu list (Account, Support): icon, title, subtitle, chevron. */
export function MenuRow({
  icon,
  title,
  subtitle,
  onPress,
  danger = false,
  right,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  danger?: boolean;
  right?: ReactNode;
}) {
  const theme = useTheme();
  const type = useTypeface();
  const color = danger ? theme.danger : theme.primary;
  const content = (
    <View style={styles.menuRow}>
      <View style={[styles.iconChip, { backgroundColor: danger ? theme.dangerSoft : theme.primaryFaint }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <View style={styles.flex1}>
        <Text style={[styles.menuTitle, { color: danger ? theme.danger : theme.text, fontFamily: type.bodyBold }]}>{title}</Text>
        {subtitle ? <Text style={[styles.menuSubtitle, { color: theme.textSecondary, fontFamily: type.body }]}>{subtitle}</Text> : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} /> : null)}
    </View>
  );
  return onPress ? (
    <PressableScale accessibilityLabel={title} onPress={onPress} haptic={false}>
      {content}
    </PressableScale>
  ) : (
    content
  );
}

/** From → to with a dot, a dashed line and a pin (bookings, jobs, deliveries). */
export function RouteBlock({ from, to, size = 16 }: { from: string; to: string; size?: number }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={styles.route}>
      <View style={styles.routeRail}>
        <View style={[styles.routeDot, { borderColor: theme.primary }]} />
        <View style={[styles.routeDash, { borderColor: theme.line }]} />
        <Ionicons name="location" size={16} color={theme.sun} />
      </View>
      <View style={styles.routeCities}>
        <Text numberOfLines={1} style={{ fontSize: size, color: theme.text, fontFamily: type.bodyBold }}>{from}</Text>
        <Text numberOfLines={1} style={{ fontSize: size, color: theme.text, fontFamily: type.bodyBold }}>{to}</Text>
      </View>
    </View>
  );
}

/** Small icon + text pill used for facts (weight, date, distance). */
export function FactPill({ icon, text }: { icon: IconName; text: string }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={[styles.fact, { backgroundColor: theme.primaryFaint }]}>
      <Ionicons name={icon} size={13} color={theme.primary} />
      <Text style={{ fontSize: 12.5, color: theme.ink2, fontFamily: type.bodyMedium }}>{text}</Text>
    </View>
  );
}

/** Thin divider inside cards. */
export function Divider() {
  const theme = useTheme();
  return <View style={[styles.divider, { backgroundColor: theme.line }]} />;
}

/** Grey shape that gently pulses while content loads (no spinners on whole screens). */
export function Skeleton({ height = 16, width = '100%', radius = 10, style }: { height?: number; width?: number | `${number}%`; radius?: number; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0.55);
  useEffect(() => {
    if (!reduced) opacity.value = withRepeat(withTiming(1, { duration: 750 }), -1, true);
  }, [opacity, reduced]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ height, width, borderRadius: radius, backgroundColor: theme.backgroundSelected }, animated, style]} />;
}

/** Placeholder cards while a list loads. */
export function SkeletonList({ count = 3 }: { count?: number }) {
  const { t } = useTranslation();
  return (
    <View accessibilityLabel={t('mobile.loading')} accessible style={styles.skeletonList}>
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} style={styles.skeletonCard}>
          <Skeleton width="45%" height={14} />
          <Skeleton width="80%" height={18} />
          <Skeleton width="60%" height={12} />
        </Card>
      ))}
    </View>
  );
}

/** Horizontal progress bar (request steps, registration). */
export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const theme = useTheme();
  const width = useSharedValue(0);
  useEffect(() => {
    width.value = withTiming(Math.max(0, Math.min(1, value)), { duration: 500 });
  }, [value, width]);
  const animated = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  return (
    <View style={[styles.progressTrack, { backgroundColor: theme.backgroundSelected }]}>
      <Animated.View style={[styles.progressFill, { backgroundColor: color ?? theme.primary }, animated]} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  card: { borderRadius: Radius.card, borderWidth: 1 },
  cardPad: { padding: 16, gap: 12 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { fontSize: 16.5, flex: 1, letterSpacing: -0.2 },
  iconChip: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tile: { flex: 1, alignItems: 'center', gap: 8, minWidth: 64 },
  tileIcon: { width: 64, height: 64, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tileInner: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontSize: 12.5, textAlign: 'center', lineHeight: 16 },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  badgeText: { fontSize: 11 },
  stat: { borderRadius: Radius.card, borderWidth: 1, padding: 14, gap: 8, minHeight: 124 },
  statValue: { fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  statLabel: { fontSize: 12.5, lineHeight: 17 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill, alignSelf: 'flex-start', maxWidth: '100%' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontSize: 12, letterSpacing: 0.1, flexShrink: 1 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  sectionTitle: { fontSize: 18, letterSpacing: -0.3 },
  sectionAction: { fontSize: 14 },
  empty: { alignItems: 'center', paddingVertical: 28, gap: 10 },
  emptyIcon: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 17, textAlign: 'center' },
  emptyBody: { fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 300 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 52 },
  menuTitle: { fontSize: 15 },
  menuSubtitle: { fontSize: 13, marginTop: 2 },
  divider: { height: 1, marginVertical: 2 },
  skeletonList: { gap: 12 },
  skeletonCard: { gap: 10 },
  route: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  routeRail: { alignItems: 'center', width: 16, paddingVertical: 3 },
  routeDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3 },
  routeDash: { flex: 1, borderLeftWidth: 2, borderStyle: 'dashed', marginVertical: 3, minHeight: 12 },
  routeCities: { flex: 1, justifyContent: 'space-between', gap: 10 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4 },
});
