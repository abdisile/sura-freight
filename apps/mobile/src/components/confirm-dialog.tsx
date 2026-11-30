import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, ZoomIn } from 'react-native-reanimated';

import { Button } from '@/components/button';
import { cardShadow } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

/**
 * A centred confirmation dialog (e.g. "Sign out?"). Tapping outside, Cancel, the Android back button or
 * Escape on the web closes it without doing anything. The confirm button can be destructive (red).
 */
export function ConfirmDialog({
  visible,
  icon,
  title,
  body,
  confirmLabel,
  cancelLabel,
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onCancel}>
      <Animated.View entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)} style={[StyleSheet.absoluteFill, styles.backdrop, { backgroundColor: theme.overlay }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={cancelLabel} style={StyleSheet.absoluteFill} onPress={busy ? undefined : onCancel} />
        <Animated.View
          entering={ZoomIn.duration(220).reduceMotion(ReduceMotion.System)}
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[styles.card, { backgroundColor: theme.surface }, cardShadow(theme)]}
        >
          <View style={[styles.icon, { backgroundColor: destructive ? theme.dangerSoft : theme.primaryFaint }]}>
            <Ionicons name={icon} size={26} color={destructive ? theme.danger : theme.primary} />
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text, fontFamily: type.heading }]}>
            {title}
          </Text>
          <Text style={[styles.body, { color: theme.textSecondary, fontFamily: type.body }]}>{body}</Text>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button label={cancelLabel} variant="outline" size="md" disabled={busy} onPress={onCancel} />
            </View>
            <View style={styles.flex}>
              <Button label={confirmLabel} variant={destructive ? 'danger' : 'primary'} size="md" loading={busy} onPress={onConfirm} />
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, borderRadius: 24, padding: 22, alignItems: 'center', gap: 10 },
  icon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { fontSize: 20, textAlign: 'center' },
  body: { fontSize: 14.5, lineHeight: 21, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 10, alignSelf: 'stretch' },
  flex: { flex: 1 },
});
