import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { BookingRow } from '@/components/booking-row';
import { FINISHED, NEEDS_CUSTOMER } from '@/components/booking-status';
import { Button } from '@/components/button';
import { ListScreen } from '@/components/curved-header';
import { FormMessage } from '@/components/form-message';
import { GreetingHeader, HeaderAction, QuickActions, Segmented, SummaryCard } from '@/components/home';
import { NotificationBell } from '@/components/notification-bell';
import { EmptyState, Enter, PressableScale, SectionTitle, SkeletonList } from '@/components/ui';
import { Palette } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { useLiveRefresh } from '@/lib/realtime';
import { loadBookings, type BookingSummary } from '@/lib/shipments-api';
import { resumePendingUploads } from '@/lib/upload';

type Filter = 'active' | 'done' | 'all';
const MOVING: string[] = ['collected', 'in_transit', 'delivery_review'];

/**
 * Customer Home: greeting header with a "where are you sending goods?" button, one summary card,
 * quick actions, anything waiting for the customer, then their bookings as a long, smooth list (live).
 */
export default function CustomerHomeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session, profile } = useAuth();
  const userId = session?.user.id;
  const [bookings, setBookings] = useState<BookingSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('active');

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

  const counts = useMemo(() => {
    const list = bookings ?? [];
    return {
      active: list.filter((b) => !FINISHED.includes(b.status)).length,
      action: list.filter((b) => NEEDS_CUSTOMER.includes(b.status)).length,
      done: list.filter((b) => FINISHED.includes(b.status)).length,
    };
  }, [bookings]);
  const attention = (bookings ?? []).find((b) => NEEDS_CUSTOMER.includes(b.status));
  // Most relevant first: bookings waiting for the customer, then goods on the road, then the rest (newest first).
  const shown = (bookings ?? [])
    .filter((b) => (filter === 'all' ? true : filter === 'done' ? FINISHED.includes(b.status) : !FINISHED.includes(b.status)))
    .map((b, index) => ({ b, index, rank: NEEDS_CUSTOMER.includes(b.status) ? 0 : MOVING.includes(b.status) ? 1 : 2 }))
    .sort((x, y) => x.rank - y.rank || x.index - y.index)
    .map(({ b }) => b);
  const openBooking = (id: string) => router.push({ pathname: '/booking/[id]', params: { id } });
  const newRequest = () => router.navigate('/customer/new-request');

  const top = (
    <>
      <Enter index={0}>
        <SummaryCard
          items={[
            { icon: 'time-outline', value: counts.active, label: t('mobile.customer.statActive'), tint: 'blue', onPress: () => setFilter('active') },
            { icon: 'hand-left-outline', value: counts.action, label: t('mobile.customer.statAction'), tint: 'amber', onPress: attention ? () => openBooking(attention.id) : undefined },
            { icon: 'checkmark-done-outline', value: counts.done, label: t('mobile.customer.statDone'), tint: 'green', onPress: () => setFilter('done') },
          ]}
        />
      </Enter>

      <Enter index={1}>
        <QuickActions
          items={[
            { icon: 'add', label: t('mobile.customer.tileNew'), tint: 'blue', onPress: newRequest },
            {
              icon: 'navigate-outline',
              label: t('mobile.customer.tileTrack'),
              tint: 'aqua',
              onPress: () => {
                const moving = (bookings ?? []).find((b) => b.status === 'in_transit' || b.status === 'collected');
                if (moving) openBooking(moving.id);
                else setFilter('active');
              },
            },
            { icon: 'notifications-outline', label: t('notifications.title'), tint: 'amber', onPress: () => router.push('/notifications') },
            { icon: 'chatbubble-ellipses-outline', label: t('nav.customer.support'), tint: 'green', onPress: () => router.navigate('/customer/support') },
          ]}
        />
      </Enter>

      {attention && (
        <Enter index={2}>
          <PressableScale onPress={() => openBooking(attention.id)} accessibilityLabel={t('mobile.customer.attentionTitle')}>
            <View style={[styles.attention, { backgroundColor: theme.sunSoft, borderColor: theme.sun }]}>
              <View style={[styles.attentionIcon, { backgroundColor: theme.sun }]}>
                <Ionicons name="alert" size={20} color={Palette.ink} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.attentionTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{t('mobile.customer.attentionTitle')}</Text>
                <Text style={[styles.small, { color: theme.ink2, fontFamily: type.body }]}>
                  {t(attention.status === 'quoted' ? 'mobile.customer.attentionQuote' : 'mobile.customer.attentionPay', { reference: attention.reference })}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.text} />
            </View>
          </PressableScale>
        </Enter>
      )}

      <View style={styles.listHead}>
        <SectionTitle title={t('mobile.customer.yourBookings')} />
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={(['active', 'done', 'all'] as Filter[]).map((f) => ({ value: f, label: t(`mobile.customer.filter.${f}`) }))}
        />
      </View>
      {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
      {!bookings && !failed && <SkeletonList />}
    </>
  );

  return (
    <ListScreen
      header={
        <GreetingHeader fullName={profile?.full_name} headline={t('mobile.customer.headline')} onAvatar={() => router.navigate('/customer/account')} right={<NotificationBell onDark />}>
          <HeaderAction label={t('mobile.customer.searchPrompt')} onPress={newRequest} />
        </GreetingHeader>
      }
      overlap={34}
      top={top}
      data={bookings ? shown : []}
      keyExtractor={(item) => item.id}
      extraData={filter}
      renderItem={(item, index) =>
        index < 8 ? (
          <Enter index={index + 3}>
            <BookingRow booking={item} onPress={() => openBooking(item.id)} />
          </Enter>
        ) : (
          <BookingRow booking={item} onPress={() => openBooking(item.id)} />
        )
      }
      empty={
        bookings ? (
          <EmptyState
            icon="cube-outline"
            title={bookings.length ? t('mobile.customer.noneInFilter') : t('bookings.emptyTitle')}
            body={bookings.length ? undefined : t('bookings.emptyBody')}
            action={!bookings.length ? <Button label={t('nav.customer.newRequest')} icon="add" iconPosition="left" size="md" fullWidth={false} onPress={newRequest} /> : undefined}
          />
        ) : undefined
      }
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  attention: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1, padding: 14 },
  attentionIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  attentionTitle: { fontSize: 15 },
  small: { fontSize: 13, lineHeight: 18 },
  listHead: { gap: 12, marginTop: 4 },
});
