import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardAwareScrollView } from '@/components/keyboard-aware';
import { DeepGradient, HeroGradient } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

const CORNER = 32;

/**
 * The coloured header (docs/DESIGN.md, like the blue reference): gradient, two faint circles, and
 * large rounded bottom corners; the first card below overlaps its edge.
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
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.shape, { paddingTop: insets.top + 10 }, style]}>
      <LinearGradient colors={deep ? DeepGradient : HeroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[styles.circle, styles.circleA]} />
      <View pointerEvents="none" style={[styles.circle, styles.circleB]} />
      <View style={styles.inner}>{children}</View>
    </View>
  );
}

/** Back button for blue headers: a translucent white circle. */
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

/** Title block for blue headers. */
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

type ScreenTopProps = {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  back?: boolean;
  fallback?: string;
  right?: ReactNode;
  /** Replaces the back/right row and the title (home screens draw their own greeting). */
  header?: ReactNode;
  /** Anything under the title inside the blue area (search field, summary). */
  headerExtra?: ReactNode;
  overlap?: number;
  deep?: boolean;
};

/** The blue block at the top of a screen; the content below is pulled up over its edge by `overlap`. */
function ScreenTop({ title, subtitle, eyebrow, back = false, fallback, right, header, headerExtra, overlap = 26, deep }: ScreenTopProps) {
  return (
    <CurvedHeader deep={deep}>
      {header ?? (
        <>
          {back || right ? (
            <View style={styles.topRow}>
              {back ? <HeaderBack fallback={fallback} /> : <View />}
              <View style={styles.right}>{right}</View>
            </View>
          ) : null}
          {title ? <HeaderTitle title={title} subtitle={subtitle} eyebrow={eyebrow} /> : null}
        </>
      )}
      {headerExtra}
      <View style={{ height: overlap }} />
    </CurvedHeader>
  );
}

/**
 * A full screen with the curved header scrolling along with the content. The first child is pulled up
 * over the header's edge (overlap), like the cards in the reference design.
 */
export function Screen({
  children,
  overlap = 26,
  refreshing,
  onRefresh,
  contentStyle,
  ...top
}: ScreenTopProps & {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <KeyboardAwareScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor="#FFFFFF" colors={[theme.primary]} /> : undefined
        }
      >
        <ScreenTop overlap={overlap} {...top} />
        <View style={[styles.content, { marginTop: -overlap }, contentStyle]}>{children}</View>
      </KeyboardAwareScrollView>
    </View>
  );
}

/**
 * The same screen for long lists: only the rows on screen are drawn (FlatList), so hundreds of items
 * scroll smoothly. `top` is the content above the list (pulled up over the header like Screen's).
 */
export function ListScreen<T>({
  data,
  renderItem,
  keyExtractor,
  top: topContent,
  empty,
  footer,
  overlap = 26,
  refreshing,
  onRefresh,
  extraData,
  ...top
}: ScreenTopProps & {
  data: readonly T[];
  renderItem: (item: T, index: number) => ReactElement;
  keyExtractor: (item: T) => string;
  top?: ReactNode;
  empty?: ReactNode;
  footer?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  extraData?: unknown;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <FlatList
        data={data}
        keyExtractor={keyExtractor}
        extraData={extraData}
        renderItem={({ item, index }) => <View style={styles.item}>{renderItem(item, index)}</View>}
        ItemSeparatorComponent={Gap}
        ListHeaderComponent={
          <>
            <ScreenTop overlap={overlap} {...top} />
            <View style={[styles.content, styles.listTop, { marginTop: -overlap }]}>{topContent}</View>
          </>
        }
        ListEmptyComponent={empty ? <View style={styles.item}>{empty}</View> : undefined}
        ListFooterComponent={footer ? <View style={[styles.item, styles.footer]}>{footer}</View> : undefined}
        contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        windowSize={7}
        refreshControl={
          onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor="#FFFFFF" colors={[theme.primary]} /> : undefined
        }
      />
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shape: { borderBottomLeftRadius: CORNER, borderBottomRightRadius: CORNER, overflow: 'hidden' },
  inner: { paddingHorizontal: 20, paddingBottom: 22, gap: 14 },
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
  listTop: { paddingBottom: 12 },
  item: { paddingHorizontal: 20 },
  gap: { height: 10 },
  footer: { paddingTop: 14 },
});
