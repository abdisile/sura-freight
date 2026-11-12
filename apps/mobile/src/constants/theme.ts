/** Brand palette (chosen 2026-11-11, same as the website): navy #14213D, cream #F4EDE0, coral #FF6B5B. */
import { Platform } from 'react-native';

export const Brand = {
  navy: '#14213D',
  navySoft: '#1F2F55',
  coral: '#FF6B5B',
  white: '#F4EDE0',
} as const;

export const Colors = {
  light: {
    text: Brand.navy,
    background: Brand.white,
    backgroundElement: '#F4F6FB',
    backgroundSelected: '#E3E7F0',
    textSecondary: '#55607D',
    // coral text on white needs a darker shade to meet WCAG AA contrast.
    accentText: '#C8402F',
    accent: Brand.coral,
    onAccent: Brand.navy,
  },
  dark: {
    text: Brand.white,
    background: Brand.navy,
    backgroundElement: Brand.navySoft,
    backgroundSelected: '#2A3A66',
    textSecondary: '#AAB3CC',
    accentText: Brand.coral,
    accent: Brand.coral,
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
