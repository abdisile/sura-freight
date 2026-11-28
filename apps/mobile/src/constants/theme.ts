/**
 * Colours (docs/DESIGN.md, revised 2026-11-28): Ethiopian green as the brand, sun yellow as the
 * accent, red only for problems. Same tokens as the website.
 */
import { Platform } from 'react-native';

export const Palette = {
  brand900: '#06371B',
  brand800: '#075227',
  brand700: '#0A6B33',
  brand600: '#0E8A41',
  brand500: '#16A34A',
  brand400: '#2FBF66',
  brand200: '#BDECCD',
  brand100: '#DDF6E6',
  brand50: '#EFFBF3',
  sun: '#F5B70A',
  sun100: '#FFF4CC',
  danger: '#D83B3B',
  danger100: '#FDE3E3',
  ink: '#0F1A14',
  ink2: '#36443C',
  muted: '#66756C',
  line: '#E2EAE5',
  surface: '#FFFFFF',
  canvas: '#F3F7F4',
  white: '#FFFFFF',
} as const;

/** The green used for the curved headers and the splash (top-left to bottom-right). */
export const HeroGradient = [Palette.brand700, Palette.brand600, Palette.brand500] as const;
export const DeepGradient = [Palette.brand900, Palette.brand800, Palette.brand700] as const;

/**
 * Older screens were written for the navy/coral palette. These names keep them readable after the
 * change: "navy" is now the deep green (dark surfaces, text on the accent), "coral" the sun accent
 * (with deep-green text on it, as before) and "cream" white (text on dark surfaces).
 */
export const Brand = {
  navy: Palette.brand900,
  navySoft: Palette.brand800,
  coral: Palette.sun,
  cream: Palette.white,
  green: Palette.brand600,
  sun: Palette.sun,
} as const;

export const Colors = {
  light: {
    text: Palette.ink,
    textSecondary: Palette.muted,
    ink2: Palette.ink2,
    background: Palette.canvas,
    surface: Palette.surface,
    backgroundElement: Palette.surface,
    backgroundSelected: Palette.line,
    line: Palette.line,
    primary: Palette.brand600,
    onPrimary: Palette.white,
    primarySoft: Palette.brand100,
    primaryFaint: Palette.brand50,
    primaryText: Palette.brand700,
    accentText: Palette.brand700,
    accent: Palette.brand600,
    onAccent: Palette.white,
    sun: Palette.sun,
    sunSoft: Palette.sun100,
    onSun: Palette.ink,
    danger: Palette.danger,
    dangerSoft: Palette.danger100,
    shadow: 'rgba(10,107,51,0.10)',
    overlay: 'rgba(6,55,27,0.55)',
  },
  dark: {
    text: '#E9F2EC',
    textSecondary: '#9DB0A5',
    ink2: '#C3D2C9',
    background: '#0A120D',
    surface: '#111C16',
    backgroundElement: '#111C16',
    backgroundSelected: '#22352B',
    line: '#22352B',
    primary: Palette.brand400,
    onPrimary: '#04210F',
    primarySoft: '#173A26',
    primaryFaint: '#102A1B',
    primaryText: '#5FD48A',
    accentText: '#5FD48A',
    accent: Palette.brand400,
    onAccent: '#04210F',
    sun: '#F5C542',
    sunSoft: '#3A3010',
    onSun: Palette.ink,
    danger: '#F06A6A',
    dangerSoft: '#3A1717',
    shadow: 'rgba(0,0,0,0.45)',
    overlay: 'rgba(0,0,0,0.6)',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;
export type Theme = (typeof Colors)['light'] | (typeof Colors)['dark'];

/** Status groups (docs/DESIGN.md): who has to act next decides the colour. */
export type Tone = 'waiting' | 'moving' | 'done' | 'problem' | 'idle';
const TONE_OF: Record<string, Tone> = {
  draft: 'idle',
  submitted: 'waiting',
  under_review: 'waiting',
  pending: 'waiting',
  pending_review: 'waiting',
  quoted: 'waiting',
  awaiting_payment: 'waiting',
  payment_review: 'waiting',
  delivery_review: 'waiting',
  bidding_open: 'moving',
  driver_selected: 'moving',
  paid: 'moving',
  advance_paid: 'moving',
  collected: 'moving',
  in_transit: 'moving',
  active: 'moving',
  open: 'moving',
  delivered: 'done',
  settled: 'done',
  approved: 'done',
  verified: 'done',
  selected: 'done',
  completed: 'done',
  rejected: 'problem',
  suspended: 'problem',
  changes_requested: 'problem',
  withdrawn: 'idle',
  not_selected: 'idle',
  closed: 'idle',
  expired: 'problem',
};
export const toneOf = (status: string): Tone => TONE_OF[status] ?? 'idle';

export function toneColors(tone: Tone, theme: Theme): { fg: string; bg: string } {
  switch (tone) {
    case 'waiting':
      return { fg: theme === Colors.dark ? theme.sun : '#7A5800', bg: theme.sunSoft };
    case 'moving':
      return { fg: theme.primaryText, bg: theme.primarySoft };
    case 'done':
      return { fg: theme === Colors.dark ? '#E9F2EC' : Palette.brand800, bg: theme === Colors.dark ? '#1F4A31' : Palette.brand200 };
    case 'problem':
      return { fg: theme.danger, bg: theme.dangerSoft };
    default:
      return { fg: theme.textSecondary, bg: theme.backgroundSelected };
  }
}

export const Radius = { input: 12, card: 16, hero: 24, pill: 999 } as const;

/** Soft green-tinted card shadow (docs/DESIGN.md). */
export const cardShadow = (theme: Theme) => ({
  shadowColor: theme === Colors.dark ? '#000' : Palette.brand700,
  shadowOpacity: theme === Colors.dark ? 0.35 : 0.08,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: 8 },
  elevation: 3,
});

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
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
