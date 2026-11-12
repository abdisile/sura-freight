import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

/** Banner for a whole-form result: an error (coral) or a success/info message (neutral). */
export function FormMessage({ tone, children }: { tone: 'error' | 'success' | 'info'; children: string }) {
  const theme = useTheme();
  const type = useTypeface();
  const error = tone === 'error';
  return (
    <Animated.View
      entering={FadeInDown.duration(260).springify().damping(18)}
      exiting={FadeOut.duration(150)}
      accessibilityLiveRegion="polite"
      style={[
        styles.box,
        error
          ? { backgroundColor: 'rgba(255,107,91,0.14)', borderColor: 'rgba(255,107,91,0.45)' }
          : { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected },
      ]}
    >
      <Ionicons
        name={error ? 'alert-circle' : tone === 'success' ? 'checkmark-circle' : 'information-circle'}
        size={20}
        color={error ? theme.accentText : tone === 'success' ? Brand.coral : theme.textSecondary}
      />
      <Text style={[styles.text, { color: theme.text, fontFamily: type.bodyMedium }]}>{children}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1, borderRadius: 16, padding: 14 },
  text: { flex: 1, fontSize: 14, lineHeight: 20 },
});
