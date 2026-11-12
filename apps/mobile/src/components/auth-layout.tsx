import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

import { LanguageSwitcher } from './language-switcher';

/**
 * Shared frame for sign-in, sign-up and password screens: back button, language chips,
 * a large title, and a scrolling form that stays above the keyboard.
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
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.screen}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.topRow}>
              {showBack ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('nav.backToStart')}
                  hitSlop={10}
                  onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
                  style={[styles.back, { backgroundColor: theme.backgroundElement }]}
                >
                  <Ionicons name="chevron-back" size={22} color={theme.text} />
                </Pressable>
              ) : (
                <View />
              )}
              <LanguageSwitcher />
            </View>

            <Animated.View entering={FadeInDown.duration(500).springify().damping(18)} style={styles.header}>
              <Text accessibilityRole="header" style={[styles.title, { color: theme.text, fontFamily: type.display }]}>
                {title}
              </Text>
              {subtitle && <Text style={[styles.subtitle, { color: theme.textSecondary, fontFamily: type.body }]}>{subtitle}</Text>}
            </Animated.View>

            <Animated.View entering={FadeInDown.delay(110).duration(500).springify().damping(18)} style={styles.form}>
              {children}
            </Animated.View>

            {footer && <Animated.View entering={FadeInDown.delay(220).duration(500)}>{footer}</Animated.View>}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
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
        <Text style={[styles.switchText, { color: theme.accentText, fontFamily: type.bodyBold }]}>{action}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 22, paddingBottom: 40, gap: 24, flexGrow: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  header: { gap: 10, marginTop: 4 },
  title: { fontSize: 34, lineHeight: 40, letterSpacing: -0.8 },
  subtitle: { fontSize: 15.5, lineHeight: 23 },
  form: { gap: 18 },
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  switchText: { fontSize: 15 },
});
