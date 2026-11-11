/** Brand palette (chosen 2026-11-11, same as the website): navy #0F1B3D, white, hot pink #FF3D8B. */
import { Platform } from 'react-native';

export const Brand = {
  navy: '#0F1B3D',
  navySoft: '#1A2852',
  pink: '#FF3D8B',
  white: '#FFFFFF',
} as const;

export const Colors = {
  light: {
    text: Brand.navy,
    background: Brand.white,
    backgroundElement: '#F4F6FB',
    backgroundSelected: '#E3E7F0',
    textSecondary: '#55607D',
    // Pink text on white needs a darker shade to meet WCAG AA contrast.
    accentText: '#D81B6A',
    accent: Brand.pink,
    onAccent: Brand.navy,
  },
  dark: {
    text: Brand.white,
    background: Brand.navy,
    backgroundElement: Brand.navySoft,
    backgroundSelected: '#2A3A66',
    textSecondary: '#AAB3CC',
    accentText: Brand.pink,
    accent: Brand.pink,
    onAccent: Brand.navy,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
