import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AuthLayout } from '@/components/auth-layout';
import { formatMoment } from '@/components/booking-status';
import { FormMessage } from '@/components/form-message';
import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { bookingIdByReference, loadNotifications, markAllRead, type AppNotification } from '@/lib/notifications-api';
import { useLiveRefresh } from '@/lib/realtime';

/** In-app notifications (customer and driver). Opening the list marks them as read. */
export default function NotificationsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session } = useAuth();
  const userId = session?.user.id;
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await loadNotifications();
      setItems(list);
      setFailed(false);
      if (list.some((n) => !n.read_at)) await markAllRead();
    } catch {
      setFailed(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useLiveRefresh(userId ? [{ table: 'notifications', filter: `user_id=eq.${userId}` }] : null, load);

  const text = (n: AppNotification) =>
    t(n.i18n_key, { ...n.params, statusLabel: n.params.status ? t(`booking.status.${n.params.status}`) : '' });

  async function open(n: AppNotification) {
    if (n.params.reference) {
      const id = await bookingIdByReference(n.params.reference);
      if (id) router.push({ pathname: '/booking/[id]', params: { id } });
    } else if (n.type.startsWith('payout')) {
      router.navigate('/driver/deliveries');
    } else if (n.params.job_code) {
      router.navigate('/driver/bids');
    }
  }

  return (
    <AuthLayout title={t('notifications.title')}>
      {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
      {!items && !failed && <ActivityIndicator color={theme.accent} />}
      {items && items.length === 0 && (
        <View style={[styles.empty, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="notifications-off-outline" size={32} color={theme.textSecondary} />
          <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('notifications.empty')}</Text>
        </View>
      )}
      {items && items.length > 0 && (
        <View style={[styles.list, { backgroundColor: theme.backgroundElement }]}>
          {items.map((n, i) => (
            <Pressable
              key={n.id}
              accessibilityRole="button"
              onPress={() => open(n)}
              style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.backgroundSelected }]}
            >
              <View style={[styles.dot, { backgroundColor: n.read_at ? 'transparent' : Brand.coral }]} />
              <View style={styles.flex}>
                <Text style={[styles.body, { color: theme.text, fontFamily: n.read_at ? type.body : type.bodyMedium }]}>{text(n)}</Text>
                <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{formatMoment(n.created_at, i18n.language)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Pressable>
          ))}
        </View>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  list: { borderRadius: 24, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  empty: { borderRadius: 24, padding: 24, gap: 10, alignItems: 'center' },
});
