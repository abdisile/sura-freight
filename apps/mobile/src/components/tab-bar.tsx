import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cardShadow } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { tapFeedback } from '@/lib/haptics';

export type TabIcon = { idle: keyof typeof Ionicons.glyphMap; active: keyof typeof Ionicons.glyphMap };

/**
 * Bottom navigation (docs/DESIGN.md, like the reference): a white bar with rounded top corners and a
 * soft shadow; the active tab gets a green pill behind a filled icon that springs in, and a bold green
 * label. 3–5 destinations, always-visible labels, 52pt+ touch targets, safe-area padding.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab, icons }: BottomTabBarProps & { icons: Record<string, TabIcon> }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    // The page colour behind the bar, so its rounded corners never show the navigator's black.
    <View style={{ backgroundColor: theme.background }}>
      <View style={[styles.bar, { backgroundColor: theme.surface, paddingBottom: Math.max(insets.bottom, 10) }, { ...cardShadow(theme), shadowOffset: { width: 0, height: -6 }, elevation: 12 }]}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const options = descriptors[route.key]?.options;
          const label = typeof options?.title === 'string' ? options.title : route.name;

          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              tapFeedback();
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
  const active = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    active.value = withSpring(focused ? 1 : 0, { damping: 16, stiffness: 220 });
  }, [focused, active]);
  const pill = useAnimatedStyle(() => ({ opacity: active.value, transform: [{ scaleX: 0.6 + active.value * 0.4 }] }));
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: -active.value * 1.5 }] }));
  const color = focused ? theme.primary : theme.textSecondary;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.item}
    >
      <Animated.View style={[styles.iconWrap, lift]}>
        <Animated.View style={[styles.pill, { backgroundColor: theme.primarySoft }, pill]} />
        <Ionicons name={focused ? (icon?.active ?? 'ellipse') : (icon?.idle ?? 'ellipse-outline')} size={22} color={color} />
      </Animated.View>
      <Text numberOfLines={1} style={[styles.label, { color, fontFamily: focused ? type.bodyBold : type.bodyMedium }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingTop: 10, paddingHorizontal: 6, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  item: { flex: 1, alignItems: 'center', gap: 4, minHeight: 52 },
  iconWrap: { width: 60, height: 32, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 16 },
  label: { fontSize: 11.5, letterSpacing: 0.1 },
});
