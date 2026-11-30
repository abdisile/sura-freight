import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Palette } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  /** primary = blue call to action; secondary = soft blue; outline = white with a border; ghost = text only; danger = red, for destructive confirmations. */
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  icon?: keyof typeof Ionicons.glyphMap;
  iconPosition?: 'left' | 'right';
  loading?: boolean;
  /** Use on the blue headers so outline/ghost/secondary read correctly. */
  onDark?: boolean;
  fullWidth?: boolean;
};

/**
 * The app's one button (docs/DESIGN.md). Springs down on press (no vibration), shows a spinner
 * while loading, and keeps a 48pt+ touch target. Blue buttons use white text.
 */
export function Button({
  label,
  variant = 'primary',
  size = 'lg',
  icon,
  iconPosition = 'right',
  loading = false,
  onDark = false,
  fullWidth = true,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const type = useTypeface();
  const pressed = useSharedValue(0);
  const inactive = disabled || loading;

  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: withSpring(1 - pressed.value * 0.04, { damping: 18, stiffness: 320 }) }],
    opacity: withTiming(inactive ? 0.5 : 1 - pressed.value * 0.08, { duration: 120 }),
  }));

  const palette = {
    primary: onDark ? { bg: '#FFFFFF', fg: Palette.brand700, border: 'transparent' } : { bg: theme.primary, fg: theme.onPrimary, border: 'transparent' },
    secondary: onDark
      ? { bg: 'rgba(255,255,255,0.16)', fg: '#FFFFFF', border: 'transparent' }
      : { bg: theme.primarySoft, fg: theme.primaryText, border: 'transparent' },
    outline: onDark
      ? { bg: 'transparent', fg: '#FFFFFF', border: 'rgba(255,255,255,0.4)' }
      : { bg: theme.surface, fg: theme.text, border: theme.line },
    ghost: { bg: 'transparent', fg: onDark ? '#FFFFFF' : theme.primaryText, border: 'transparent' },
    danger: { bg: theme.danger, fg: '#FFFFFF', border: 'transparent' },
  }[variant];

  const iconNode = icon ? <Ionicons name={icon} size={size === 'lg' ? 20 : 18} color={palette.fg} /> : null;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: loading }}
      disabled={inactive}
      onPressIn={(event) => {
        pressed.value = 1;
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        pressed.value = 0;
        onPressOut?.(event);
      }}
      style={[
        styles.base,
        size === 'lg' ? styles.lg : styles.md,
        { backgroundColor: palette.bg, borderColor: palette.border },
        variant === 'primary' && !onDark && styles.primaryShadow,
        fullWidth ? styles.fullWidth : styles.hug,
        animated,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <View style={styles.content}>
          {iconPosition === 'left' && iconNode}
          <Text style={[styles.label, { color: palette.fg, fontFamily: type.bodyBold, fontSize: size === 'lg' ? 16 : 15 }]} numberOfLines={1}>
            {label}
          </Text>
          {iconPosition === 'right' && iconNode}
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  lg: { minHeight: 56 },
  md: { minHeight: 48 },
  fullWidth: { alignSelf: 'stretch' },
  hug: { alignSelf: 'flex-start' },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { letterSpacing: -0.1 },
  primaryShadow: {
    shadowColor: Palette.brand600,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
});
