import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTypeface, type Typeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

const familyFor = (type: NonNullable<ThemedTextProps['type']>, face: Typeface) =>
  ({
    title: face.display,
    subtitle: face.display,
    smallBold: face.bodyBold,
    linkPrimary: face.bodyBold,
    default: face.body,
    small: face.body,
    link: face.bodyMedium,
    code: Fonts?.mono,
  })[type];

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const face = useTypeface();
  const color = themeColor ? theme[themeColor] : type === 'linkPrimary' ? theme.accentText : theme.text;

  return <Text style={[{ color, fontFamily: familyFor(type, face) }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  small: { fontSize: 14, lineHeight: 20 },
  smallBold: { fontSize: 14, lineHeight: 20 },
  default: { fontSize: 16, lineHeight: 25 },
  title: { fontSize: 44, lineHeight: 48, letterSpacing: -1 },
  subtitle: { fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
  link: { lineHeight: 30, fontSize: 14 },
  linkPrimary: { lineHeight: 30, fontSize: 14 },
  code: { fontWeight: Platform.select({ android: 700 }) ?? 500, fontSize: 12 },
});
