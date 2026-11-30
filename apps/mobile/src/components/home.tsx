// Building blocks shared by the customer and driver Home screens (docs/DESIGN.md): a greeting header,
// a header action or badge, one summary card, and a row of quick actions.
import { Ionicons } from '@expo/vector-icons';
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';

import { Card, CountUp, PressableScale } from '@/components/ui';
import { Palette, Tints, type Tint } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { greetingKey } from '@/lib/greeting';

type IconName = keyof typeof Ionicons.glyphMap;

const GREETING_ICON: Record<ReturnType<typeof greetingKey>, IconName> = {
  'mobile.greeting.morning': 'sunny',
  'mobile.greeting.afternoon': 'partly-sunny',
  'mobile.greeting.evening': 'moon',
};

export function initialsOf(name: string | null | undefined): string {
  return (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

/**
 * Home header: avatar with initials (opens the account), a time-of-day greeting with the first name,
 * the bell, then a short headline and whatever the screen adds (an action or a badge).
 */
export function GreetingHeader({
  fullName,
  headline,
  onAvatar,
  right,
  children,
}: {
  fullName?: string | null;
  headline: string;
  onAvatar: () => void;
  right?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const type = useTypeface();
  const key = greetingKey();
  const firstName = fullName?.trim().split(/\s+/)[0];
  return (
    <View style={styles.header}>
      <View style={styles.topRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('nav.customer.account')} onPress={onAvatar} hitSlop={6} style={({ pressed }) => [styles.avatar, { opacity: pressed ? 0.8 : 1 }]}>
          <Text style={[styles.initials, { fontFamily: type.heading }]}>{initialsOf(fullName) || '?'}</Text>
        </Pressable>
        <View style={styles.flex}>
          <View style={styles.greetRow}>
            <Ionicons name={GREETING_ICON[key]} size={14} color="#FDE68A" />
            <Text style={[styles.greet, { fontFamily: type.bodyMedium }]}>{t(`${key}Plain`)}</Text>
          </View>
          <Text numberOfLines={1} style={[styles.name, { fontFamily: type.heading }]}>
            {firstName ?? t('app.name')}
          </Text>
        </View>
        {right}
      </View>
      <Animated.Text
        accessibilityRole="header"
        entering={FadeInDown.duration(420).reduceMotion(ReduceMotion.System)}
        style={[styles.headline, { fontFamily: type.display }]}
      >
        {headline}
      </Animated.Text>
      {children}
    </View>
  );
}

/** A white, search-style button in the blue header (the customer's way into a new request). */
export function HeaderAction({ label, onPress }: { label: string; onPress: () => void }) {
  const type = useTypeface();
  return (
    <Animated.View entering={FadeInDown.delay(120).duration(420).reduceMotion(ReduceMotion.System)}>
      <PressableScale accessibilityLabel={label} onPress={onPress} style={styles.action}>
        <View style={[styles.actionIcon, { backgroundColor: Palette.brand50 }]}>
          <Ionicons name="location" size={18} color={Palette.brand600} />
        </View>
        <Text numberOfLines={1} style={[styles.actionText, { fontFamily: type.bodyMedium }]}>
          {label}
        </Text>
        <View style={[styles.actionGo, { backgroundColor: Palette.sun }]}>
          <Ionicons name="add" size={22} color={Palette.ink} />
        </View>
      </PressableScale>
    </Animated.View>
  );
}

/** A small translucent badge in the blue header, e.g. "Approved driver". */
export function HeaderBadge({ icon, label }: { icon: IconName; label: string }) {
  const type = useTypeface();
  return (
    <Animated.View entering={FadeInDown.delay(120).duration(420).reduceMotion(ReduceMotion.System)} style={styles.badge}>
      <Ionicons name={icon} size={15} color="#FFFFFF" />
      <Text style={[styles.badgeText, { fontFamily: type.bodyBold }]}>{label}</Text>
    </Animated.View>
  );
}

/** One card with up to three numbers side by side (real data only). */
export function SummaryCard({ items }: { items: { icon: IconName; value: number; label: string; tint: Tint; onPress?: () => void }[] }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <Card padded={false} style={styles.summary}>
      {items.map((item, index) => {
        const tint = Tints[item.tint];
        return (
          <Fragment key={item.label}>
            {index > 0 && <View style={[styles.divider, { backgroundColor: theme.line }]} />}
            <Pressable
              accessibilityRole={item.onPress ? 'button' : undefined}
              accessibilityLabel={`${item.label}: ${item.value}`}
              disabled={!item.onPress}
              onPress={item.onPress}
              style={({ pressed }) => [styles.summaryItem, { opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={[styles.summaryIcon, { backgroundColor: tint.bg }]}>
                <Ionicons name={item.icon} size={16} color={tint.fg} />
              </View>
              <CountUp value={item.value} style={[styles.summaryValue, { color: theme.text, fontFamily: type.heading }]} />
              <Text numberOfLines={1} style={[styles.summaryLabel, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>
                {item.label}
              </Text>
            </Pressable>
          </Fragment>
        );
      })}
    </Card>
  );
}

/** Four round quick actions with soft tints and labels, with an optional count badge. */
export function QuickActions({ items }: { items: { icon: IconName; label: string; tint: Tint; badge?: number; onPress: () => void }[] }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={styles.actions}>
      {items.map((item) => {
        const tint = Tints[item.tint];
        return (
          <PressableScale key={item.label} accessibilityLabel={item.badge ? `${item.label}: ${item.badge}` : item.label} onPress={item.onPress} style={styles.quick}>
            <View style={[styles.circle, { backgroundColor: tint.bg }]}>
              <Ionicons name={item.icon} size={24} color={tint.fg} />
              {item.badge ? (
                <View style={[styles.count, { backgroundColor: theme.sun, borderColor: theme.background }]}>
                  <Text style={[styles.countText, { color: theme.onSun, fontFamily: type.bodyBold }]}>{item.badge > 9 ? '9+' : item.badge}</Text>
                </View>
              ) : null}
            </View>
            <Text numberOfLines={2} style={[styles.quickLabel, { color: theme.text, fontFamily: type.bodyMedium }]}>
              {item.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** A segmented control: one rounded track, the chosen option on a white pill. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View accessibilityRole="tablist" style={[styles.track, { backgroundColor: theme.primaryFaint }]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && [styles.segmentOn, { backgroundColor: theme.surface }]]}
          >
            <Text numberOfLines={1} style={[styles.segmentText, { color: selected ? theme.primaryText : theme.textSecondary, fontFamily: selected ? type.bodyBold : type.bodyMedium }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { color: '#FFFFFF', fontSize: 16 },
  greetRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  greet: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  name: { color: '#FFFFFF', fontSize: 19, lineHeight: 25 },
  headline: { color: '#FFFFFF', fontSize: 27, lineHeight: 34, letterSpacing: -0.5 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingVertical: 7,
    paddingLeft: 7,
    paddingRight: 7,
    shadowColor: '#0A1B4D',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  actionIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  actionText: { flex: 1, color: Palette.muted, fontSize: 15 },
  actionGo: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  badgeText: { color: '#FFFFFF', fontSize: 13 },
  summary: { flexDirection: 'row', paddingVertical: 14, paddingHorizontal: 6 },
  divider: { width: 1, marginVertical: 6 },
  summaryItem: { flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  summaryIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  summaryValue: { fontSize: 22, lineHeight: 28 },
  summaryLabel: { fontSize: 12.5 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  quick: { flex: 1, alignItems: 'center', gap: 8 },
  circle: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: -2, right: -2, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  countText: { fontSize: 11 },
  quickLabel: { fontSize: 12.5, textAlign: 'center', lineHeight: 16 },
  track: { flexDirection: 'row', borderRadius: 999, padding: 4, gap: 4 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 6, minHeight: 38 },
  segmentOn: { shadowColor: '#0A1B4D', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  segmentText: { fontSize: 13 },
});
