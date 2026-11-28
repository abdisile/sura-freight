import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { FormMessage } from '@/components/form-message';
import { NotificationBell } from '@/components/notification-bell';
import { BookingStatusChip, formatDay } from '@/components/booking-status';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { useLiveRefresh } from '@/lib/realtime';
import { loadBookings, type BookingSummary } from '@/lib/shipments-api';
import { resumePendingUploads } from '@/lib/upload';

/** Customer "Bookings": their requests, newest first. */
export default function CustomerBookingsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const [bookings, setBookings] = useState<BookingSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { session } = useAuth();
  const userId = session?.user.id;

  const load = useCallback(async () => {
    try {
      setBookings(await loadBookings());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Status changes made by staff appear immediately.
  useLiveRefresh(userId ? [{ table: 'shipments', filter: `customer_id=eq.${userId}` }] : null, load);

  // Photos or receipts left unfinished (e.g. the app closed while offline) continue in the background.
  useEffect(() => {
    resumePendingUploads('shipment-file', () => {}).catch(() => {});
  }, []);

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.flex}>
        <FlatList
          data={bookings ?? []}
          keyExtractor={(b) => b.id}
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={theme.accent}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }
          ListHeaderComponent={
            <View style={styles.headerBlock}>
              <View style={styles.titleRow}>
                <Text style={[styles.title, { color: theme.text, fontFamily: type.display }]}>{t('nav.customer.bookings')}</Text>
                <NotificationBell />
              </View>
              {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
              {!bookings && !failed && <ActivityIndicator color={theme.accent} />}
            </View>
          }
          ListEmptyComponent={
            bookings ? (
              <View style={[styles.empty, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="cube-outline" size={36} color={theme.textSecondary} />
                <Text style={[styles.emptyTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{t('bookings.emptyTitle')}</Text>
                <Text style={[styles.small, styles.center, { color: theme.textSecondary, fontFamily: type.body }]}>{t('bookings.emptyBody')}</Text>
                <Button label={t('nav.customer.newRequest')} icon="add" onPress={() => router.navigate('/customer/new-request')} />
              </View>
            ) : undefined
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/booking/[id]', params: { id: item.id } })}
              style={({ pressed }) => [styles.card, { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.85 : 1 }]}
            >
              <View style={styles.row}>
                <Text style={[styles.reference, { color: theme.text, fontFamily: type.bodyBold }]}>{item.reference}</Text>
                <BookingStatusChip status={item.status} />
              </View>
              <View style={styles.route}>
                <Text numberOfLines={1} style={[styles.city, { color: theme.text, fontFamily: type.bodyMedium }]}>{item.pickup_city}</Text>
                <Ionicons name="arrow-forward" size={16} color={theme.textSecondary} />
                <Text numberOfLines={1} style={[styles.city, { color: theme.text, fontFamily: type.bodyMedium }]}>{item.delivery_city}</Text>
              </View>
              <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
                {t('bookings.collection', { date: formatDay(item.preferred_collection_date, i18n.language), window: t(`request.windows.${item.preferred_window}`) })}
              </Text>
            </Pressable>
          )}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 20, gap: 12, paddingBottom: 40 },
  headerBlock: { gap: 14, marginBottom: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 40, lineHeight: 46, letterSpacing: -1 },
  card: { borderRadius: 24, padding: 16, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  reference: { fontSize: 15, letterSpacing: 0.5 },
  route: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  city: { fontSize: 17, flexShrink: 1 },
  small: { fontSize: 13, lineHeight: 18 },
  center: { textAlign: 'center' },
  empty: { borderRadius: 24, padding: 24, gap: 12, alignItems: 'center' },
  emptyTitle: { fontSize: 18 },
});
