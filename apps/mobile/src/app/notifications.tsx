import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { formatMoment } from '@/components/booking-status';
import { Screen } from '@/components/curved-header';
import { FormMessage } from '@/components/form-message';
import { Card, EmptyState, Enter, PressableScale, SkeletonList } from '@/components/ui';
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

  const iconFor = (n: AppNotification): keyof typeof Ionicons.glyphMap =>
    n.type.startsWith('payout') || n.type.startsWith('payment') ? 'cash-outline' : n.params.job_code ? 'briefcase-outline' : 'cube-outline';

  return (
    <Screen back title={t('notifications.title')} subtitle={t('mobile.notifications.subtitle')}>
      {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
      {!items && !failed && <SkeletonList />}
      {items && items.length === 0 && <EmptyState icon="notifications-off-outline" title={t('notifications.empty')} />}
      {items?.map((n, i) => (
        <Enter key={n.id} index={i}>
          <PressableScale haptic={false} accessibilityLabel={text(n)} onPress={() => open(n)}>
            <Card style={styles.row}>
              <View style={[styles.icon, { backgroundColor: n.read_at ? theme.primaryFaint : theme.primarySoft }]}>
                <Ionicons name={iconFor(n)} size={20} color={theme.primary} />
                {!n.read_at && <View style={[styles.unread, { backgroundColor: theme.sun, borderColor: theme.surface }]} />}
              </View>
              <View style={styles.flex}>
                <Text style={[styles.body, { color: theme.text, fontFamily: n.read_at ? type.body : type.bodyBold }]}>{text(n)}</Text>
                <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{formatMoment(n.created_at, i18n.language)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
            </Card>
          </PressableScale>
        </Enter>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  unread: { position: 'absolute', top: -2, right: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  body: { fontSize: 14.5, lineHeight: 20 },
  small: { fontSize: 12.5, lineHeight: 17 },
});
