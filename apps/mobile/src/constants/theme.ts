/**
 * Colours (docs/DESIGN.md, revised 2026-11-28 to the blue reference you sent): royal blue as the
 * brand, amber for "needs action", green for done, red only for problems. Same tokens as the website.
 */
import { Platform } from 'react-native';

export const Palette = {
  brand900: '#0A1B4D',
  brand800: '#0F2A75',
  brand700: '#1640B8',
  brand600: '#1F5BF0',
  brand500: '#3B7BFF',
  brand400: '#6E9DFF',
  brand200: '#C7D8FF',
  brand100: '#E2EBFF',
  brand50: '#F1F5FF',
  sun: '#F59E0B',
  sun100: '#FEF3C7',
  success: '#16A34A',
  success100: '#DCFCE7',
  danger: '#E5484D',
  danger100: '#FDE7E8',
  aqua: '#06B6D4',
  aqua700: '#0E7490',
  aqua100: '#CFFAFE',
  ink: '#0F172A',
  ink2: '#334155',
  muted: '#64748B',
  line: '#E2E8F0',
  surface: '#FFFFFF',
  canvas: '#F4F7FC',
  white: '#FFFFFF',
} as const;

/** The blue used for the headers and the splash (top-left to bottom-right). */
export const HeroGradient = [Palette.brand700, Palette.brand600, Palette.brand500] as const;
export const DeepGradient = [Palette.brand900, Palette.brand800, Palette.brand700] as const;

/**
 * Older screens were written for the navy/coral palette. These names keep them readable after the
 * change: "navy" is now the deep blue (dark surfaces, text on the accent), "coral" the amber accent
 * and "cream" white (text on dark surfaces).
 */
export const Brand = {
  navy: Palette.brand900,
  navySoft: Palette.brand800,
  coral: Palette.sun,
  cream: Palette.white,
  sun: Palette.sun,
} as const;

export const Colors = {
  light: {
    text: Palette.ink,
    textSecondary: Palette.muted,
    ink2: Palette.ink2,
    background: Palette.white,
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
    success: Palette.success,
    successSoft: Palette.success100,
    shadow: 'rgba(22,64,184,0.10)',
    overlay: 'rgba(10,27,77,0.55)',
  },
  dark: {
    text: '#E8EEFA',
    textSecondary: '#94A3B8',
    ink2: '#CBD5E1',
    background: '#0A0F1C',
    surface: '#121A2C',
    backgroundElement: '#121A2C',
    backgroundSelected: '#23304A',
    line: '#23304A',
    primary: '#5B8CFF',
    onPrimary: '#FFFFFF',
    primarySoft: '#1A2A52',
    primaryFaint: '#141F3D',
    primaryText: '#8AB0FF',
    accentText: '#8AB0FF',
    accent: '#5B8CFF',
    onAccent: '#FFFFFF',
    sun: '#FBBF24',
    sunSoft: '#3A2A0A',
    onSun: Palette.ink,
    danger: '#F87171',
    dangerSoft: '#3A1719',
    success: '#4ADE80',
    successSoft: '#123222',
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
      return { fg: theme === Colors.dark ? theme.sun : '#92400E', bg: theme.sunSoft };
    case 'moving':
      return { fg: theme.primaryText, bg: theme.primarySoft };
    case 'done':
      return { fg: theme === Colors.dark ? theme.success : '#15803D', bg: theme.successSoft };
    case 'problem':
      return { fg: theme.danger, bg: theme.dangerSoft };
    default:
      return { fg: theme.textSecondary, bg: theme.backgroundSelected };
  }
}

export const Radius = { input: 12, card: 16, hero: 24, pill: 999 } as const;

/** Soft tints for icons in quick actions and list rows (blue, amber, green, aqua: the website's third colour). */
export type Tint = 'blue' | 'amber' | 'green' | 'aqua';
export const Tints: Record<Tint, { bg: string; fg: string }> = {
  blue: { bg: Palette.brand50, fg: Palette.brand600 },
  amber: { bg: Palette.sun100, fg: '#B45309' },
  green: { bg: Palette.success100, fg: '#15803D' },
  aqua: { bg: Palette.aqua100, fg: Palette.aqua700 },
};

/** Soft blue-tinted card shadow (docs/DESIGN.md). */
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
