import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/brand-mark';
import { CurvedHeader, HeaderBack } from '@/components/curved-header';
import { Card } from '@/components/ui';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

import { LanguageSwitcher } from './language-switcher';

/**
 * Shared frame for sign-in, sign-up and password screens (docs/DESIGN.md): a rounded blue header with
 * the brand mark, title and language picker, and the form in a white card that overlaps the curve and
 * stays above the keyboard.
 */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  showBack = true,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Shown under the form, e.g. "New here? Create account". */
  footer?: ReactNode;
  showBack?: boolean;
}) {
  const theme = useTheme();
  const type = useTypeface();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <CurvedHeader>
            <View style={styles.topRow}>
              {showBack ? <HeaderBack /> : <View />}
              <LanguageSwitcher onDark />
            </View>
            <Animated.View entering={FadeInDown.duration(420).reduceMotion(ReduceMotion.System)} style={styles.brandRow}>
              <BrandMark size={52} />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(80).duration(420).reduceMotion(ReduceMotion.System)} style={styles.heading}>
              <Text accessibilityRole="header" style={[styles.title, { fontFamily: type.heading }]}>
                {title}
              </Text>
              {subtitle && <Text style={[styles.subtitle, { fontFamily: type.body }]}>{subtitle}</Text>}
            </Animated.View>
            <View style={styles.overlapSpace} />
          </CurvedHeader>

          <Animated.View entering={FadeInDown.delay(160).duration(460).reduceMotion(ReduceMotion.System)} style={styles.body}>
            <Card style={styles.form}>{children}</Card>
            {footer && <View>{footer}</View>}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** "Question? Action" row used under auth forms. */
export function AuthSwitch({ question, action, onPress }: { question: string; action: string; onPress: () => void }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={styles.switchRow}>
      <Text style={[styles.switchText, { color: theme.textSecondary, fontFamily: type.body }]}>{question}</Text>
      <Pressable accessibilityRole="link" hitSlop={8} onPress={onPress}>
        <Text style={[styles.switchText, { color: theme.primaryText, fontFamily: type.bodyBold }]}>{action}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 42 },
  brandRow: { marginTop: 4 },
  heading: { gap: 8 },
  title: { color: '#FFFFFF', fontSize: 28, lineHeight: 36, letterSpacing: -0.4 },
  subtitle: { color: 'rgba(255,255,255,0.86)', fontSize: 15, lineHeight: 22 },
  overlapSpace: { height: 18 },
  body: { paddingHorizontal: 20, marginTop: -30, gap: 18 },
  form: { gap: 18, padding: 20 },
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  switchText: { fontSize: 15 },
});
