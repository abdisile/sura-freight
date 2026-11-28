import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { bookingProgress, BookingStatusChip, FINISHED, formatDay, NEEDS_CUSTOMER } from '@/components/booking-status';
import { Button } from '@/components/button';
import { Screen } from '@/components/curved-header';
import { FormMessage } from '@/components/form-message';
import { NotificationBell } from '@/components/notification-bell';
import { Card, EmptyState, Enter, IconTile, PressableScale, ProgressBar, SectionTitle, SkeletonList, StatCard } from '@/components/ui';
import { cardShadow, Palette } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { greetingKey } from '@/lib/greeting';
import { useLiveRefresh } from '@/lib/realtime';
import { loadBookings, type BookingSummary } from '@/lib/shipments-api';
import { resumePendingUploads } from '@/lib/upload';

type Filter = 'active' | 'done' | 'all';

/** Customer home: greeting, new request, quick actions, counts, and their bookings (live). */
export default function CustomerHomeScreen() {
  const { t, i18n } = useTranslation();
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
  const shown = (bookings ?? []).filter((b) => (filter === 'all' ? true : filter === 'done' ? FINISHED.includes(b.status) : !FINISHED.includes(b.status)));
  const firstName = profile?.full_name?.trim().split(/\s+/)[0];
  const openBooking = (id: string) => router.push({ pathname: '/booking/[id]', params: { id } });

  return (
    <Screen
      eyebrow={firstName ? t(greetingKey(), { name: firstName }) : t(`${greetingKey()}Plain`)}
      title={t('mobile.customer.headline')}
      right={<NotificationBell onDark />}
      overlap={44}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <Enter index={0}>
        <View style={[styles.hero, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
          <View style={styles.heroText}>
            <Text style={[styles.heroTitle, { color: theme.text, fontFamily: type.heading }]}>{t('mobile.customer.heroTitle')}</Text>
            <Text style={[styles.heroBody, { color: theme.textSecondary, fontFamily: type.body }]}>{t('mobile.customer.heroBody')}</Text>
            <Button label={t('nav.customer.newRequest')} icon="add" iconPosition="left" size="md" fullWidth={false} onPress={() => router.navigate('/customer/new-request')} />
          </View>
          <View style={[styles.heroArt, { backgroundColor: theme.primaryFaint }]}>
            <MaterialCommunityIcons name="truck-fast" size={46} color={Palette.brand600} />
            <View style={[styles.heroBox, { backgroundColor: Palette.sun }]}>
              <MaterialCommunityIcons name="package-variant-closed" size={18} color={Palette.ink} />
            </View>
          </View>
        </View>
      </Enter>

      <Enter index={1} style={styles.tiles}>
        <IconTile icon="add-circle-outline" label={t('mobile.customer.tileNew')} onPress={() => router.navigate('/customer/new-request')} />
        <IconTile
          icon="navigate-outline"
          label={t('mobile.customer.tileTrack')}
          onPress={() => {
            const moving = (bookings ?? []).find((b) => b.status === 'in_transit' || b.status === 'collected');
            if (moving) openBooking(moving.id);
            else setFilter('active');
          }}
        />
        <IconTile icon="notifications-outline" label={t('notifications.title')} onPress={() => router.push('/notifications')} />
        <IconTile icon="chatbubble-ellipses-outline" label={t('nav.customer.support')} onPress={() => router.navigate('/customer/support')} />
      </Enter>

      <Enter index={2} style={styles.stats}>
        <StatCard icon="time-outline" value={counts.active} label={t('mobile.customer.statActive')} tone="moving" onPress={() => setFilter('active')} />
        <StatCard icon="hand-left-outline" value={counts.action} label={t('mobile.customer.statAction')} tone="waiting" />
        <StatCard icon="checkmark-done-outline" value={counts.done} label={t('mobile.customer.statDone')} tone="done" onPress={() => setFilter('done')} />
      </Enter>

      {attention && (
        <Enter index={3}>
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

      <SectionTitle title={t('nav.customer.bookings')} />
      <View style={styles.filters} accessibilityRole="tablist">
        {(['active', 'done', 'all'] as Filter[]).map((f) => {
          const selected = filter === f;
          return (
            <Pressable
              key={f}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setFilter(f)}
              style={[styles.filter, { backgroundColor: selected ? theme.primary : theme.surface, borderColor: selected ? theme.primary : theme.line }]}
            >
              <Text style={[styles.filterText, { color: selected ? theme.onPrimary : theme.text, fontFamily: type.bodyMedium }]}>{t(`mobile.customer.filter.${f}`)}</Text>
            </Pressable>
          );
        })}
      </View>

      {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
      {!bookings && !failed && <SkeletonList />}
      {bookings && shown.length === 0 && (
        <EmptyState
          icon="cube-outline"
          title={bookings.length ? t('mobile.customer.noneInFilter') : t('bookings.emptyTitle')}
          body={bookings.length ? undefined : t('bookings.emptyBody')}
          action={!bookings.length ? <Button label={t('nav.customer.newRequest')} icon="add" iconPosition="left" size="md" fullWidth={false} onPress={() => router.navigate('/customer/new-request')} /> : undefined}
        />
      )}
      {shown.map((item, index) => (
        <Enter key={item.id} index={index + 4}>
          <PressableScale onPress={() => openBooking(item.id)} accessibilityLabel={`${item.reference}, ${t(`booking.status.${item.status}`)}`} haptic={false}>
            <Card>
              <View style={styles.row}>
                <Text style={[styles.reference, { color: theme.textSecondary, fontFamily: type.bodyBold }]}>{item.reference}</Text>
                <BookingStatusChip status={item.status} />
              </View>
              <View style={styles.route}>
                <View style={styles.routeLine}>
                  <View style={[styles.pin, { borderColor: theme.primary }]} />
                  <View style={[styles.dash, { borderColor: theme.line }]} />
                  <Ionicons name="location" size={16} color={theme.sun} />
                </View>
                <View style={styles.cities}>
                  <Text numberOfLines={1} style={[styles.city, { color: theme.text, fontFamily: type.bodyBold }]}>{item.pickup_city}</Text>
                  <Text numberOfLines={1} style={[styles.city, { color: theme.text, fontFamily: type.bodyBold }]}>{item.delivery_city}</Text>
                </View>
              </View>
              <ProgressBar value={bookingProgress(item.status)} color={FINISHED.includes(item.status) ? Palette.brand800 : undefined} />
              <View style={styles.row}>
                <View style={styles.meta}>
                  <Ionicons name="calendar-outline" size={14} color={theme.textSecondary} />
                  <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
                    {t('bookings.collection', { date: formatDay(item.preferred_collection_date, i18n.language), window: t(`request.windows.${item.preferred_window}`) })}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
              </View>
            </Card>
          </PressableScale>
        </Enter>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', borderRadius: 24, borderWidth: 1, padding: 18, gap: 12, alignItems: 'center' },
  heroText: { flex: 1, gap: 8 },
  heroTitle: { fontSize: 19, lineHeight: 25, letterSpacing: -0.3 },
  heroBody: { fontSize: 13.5, lineHeight: 19 },
  heroArt: { width: 96, height: 96, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  heroBox: { position: 'absolute', right: -6, top: -6, width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  stats: { flexDirection: 'row', gap: 10 },
  attention: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1, padding: 14 },
  attentionIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  attentionTitle: { fontSize: 15 },
  filters: { flexDirection: 'row', gap: 8, marginTop: -4 },
  filter: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  filterText: { fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  reference: { fontSize: 13, letterSpacing: 0.6 },
  route: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  routeLine: { alignItems: 'center', width: 16, paddingVertical: 3 },
  pin: { width: 12, height: 12, borderRadius: 6, borderWidth: 3 },
  dash: { flex: 1, borderLeftWidth: 2, borderStyle: 'dashed', marginVertical: 3, minHeight: 12 },
  cities: { flex: 1, justifyContent: 'space-between', gap: 10 },
  city: { fontSize: 16 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  small: { fontSize: 13, lineHeight: 18 },
});
