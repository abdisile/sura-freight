import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { selectionFeedback } from '@/lib/haptics';

export type TabIcon = { idle: keyof typeof Ionicons.glyphMap; active: keyof typeof Ionicons.glyphMap };

/**
 * Bottom navigation bar following current platform guidance: 3–5 destinations, icon + always-visible
 * label, a filled icon and a pill highlight for the active tab (Material 3 style, also at home on iOS),
 * 48pt+ touch targets, safe-area padding, and a selection haptic. The pill and icon spring between states.
 */
export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  icons,
}: BottomTabBarProps & { icons: Record<string, TabIcon> }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: theme.background, borderTopColor: theme.backgroundSelected, paddingBottom: Math.max(insets.bottom, 10) },
      ]}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const options = descriptors[route.key]?.options;
        const label = typeof options?.title === 'string' ? options.title : route.name;

        const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            selectionFeedback();
            navigateToTab(route.key);
          }
        };

        return (
          <TabItem
            key={route.key}
            label={label}
            icon={icons[route.name]}
            focused={focused}
            onPress={onPress}
            onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
          />
        );
      })}
    </View>
  );
}

function TabItem({
  label,
  icon,
  focused,
  onPress,
  onLongPress,
}: {
  label: string;
  icon?: TabIcon;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const theme = useTheme();
  const type = useTypeface();
  const progress = useSharedValue(focused ? 1 : 0);
  const press = useSharedValue(0);

  useEffect(() => {
    progress.value = withSpring(focused ? 1 : 0, { damping: 16, stiffness: 220 });
  }, [focused, progress]);

  const pill = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scaleX: interpolate(progress.value, [0, 1], [0.4, 1]) }],
  }));
  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(progress.value, [0, 1], [0, -1]) },
      { scale: withSpring(1 - press.value * 0.12, { damping: 14, stiffness: 300 }) },
    ],
  }));

  const color = focused ? theme.text : theme.textSecondary;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => (press.value = 1)}
      onPressOut={() => (press.value = 0)}
      style={styles.item}
    >
      <View style={styles.iconWrap}>
        <Animated.View style={[styles.pill, pill]} />
        <Animated.View style={iconStyle}>
          <Ionicons name={focused ? (icon?.active ?? 'ellipse') : (icon?.idle ?? 'ellipse-outline')} size={22} color={focused ? Brand.navy : color} />
        </Animated.View>
      </View>
      <Text
        numberOfLines={1}
        style={[styles.label, { color, fontFamily: focused ? type.bodyBold : type.bodyMedium }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, paddingHorizontal: 6 },
  item: { flex: 1, alignItems: 'center', gap: 4, minHeight: 52 },
  iconWrap: { width: 60, height: 32, alignItems: 'center', justifyContent: 'center' },
  // coral pill behind the active icon; the icon turns navy for contrast on coral.
  pill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 16, backgroundColor: Brand.coral },
  label: { fontSize: 11.5, letterSpacing: 0.1 },
});
