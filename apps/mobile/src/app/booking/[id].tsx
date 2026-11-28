import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AuthLayout } from '@/components/auth-layout';
import { BookingMoney } from '@/components/booking-money';
import { BookingTracking } from '@/components/booking-tracking';
import { BookingStatusChip, formatDay, formatMoment } from '@/components/booking-status';
import { Button } from '@/components/button';
import { FormMessage } from '@/components/form-message';
import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useLiveRefresh } from '@/lib/realtime';
import { loadBooking, type BookingDetail } from '@/lib/shipments-api';

/** Customer booking detail: status and timeline only (no prices or driver until later milestones). */
export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setBooking(await loadBooking(id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // The status and timeline update as soon as staff move the booking on.
  useLiveRefresh(
    id
      ? [
          { table: 'shipments', filter: `id=eq.${id}` },
          { table: 'shipment_files', filter: `shipment_id=eq.${id}` },
        ]
      : null,
    load,
  );

  const text = (style: object, color: string = theme.text) => [style, { color, fontFamily: type.body }];

  return (
    <AuthLayout title={booking?.reference ?? t('booking.title')}>
      {failed && (
        <View style={styles.block}>
          <FormMessage tone="error">{t('errors.network')}</FormMessage>
          <Button label={t('onboarding.retry')} icon="refresh" onPress={load} />
        </View>
      )}
      {!booking && !failed && <ActivityIndicator color={theme.accent} />}
      {booking && (
        <View style={styles.block}>
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.row}>
              <Text style={[styles.cardTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{t('booking.statusTitle')}</Text>
              <BookingStatusChip status={booking.status} />
            </View>
            <Text style={text(styles.small, theme.textSecondary)}>{t(`booking.statusBody.${booking.status}`)}</Text>
            <View style={styles.timeline}>
              {booking.timeline.map((entry, i) => (
                <View key={`${entry.status}-${i}`} style={styles.timelineRow}>
                  <View style={[styles.dot, { backgroundColor: i === booking.timeline.length - 1 ? Brand.coral : theme.textSecondary }]} />
                  <Text style={[styles.small, styles.flex, { color: theme.text, fontFamily: type.bodyMedium }]}>{t(`booking.status.${entry.status}`)}</Text>
                  <Text style={text(styles.small, theme.textSecondary)}>{formatMoment(entry.at, i18n.language)}</Text>
                </View>
              ))}
            </View>
          </View>

          <BookingTracking shipmentId={booking.id} status={booking.status} lastLocationAt={booking.last_location_at} />

          <BookingMoney shipmentId={booking.id} status={booking.status} reference={booking.reference} />

          <Section title={t('request.steps.goods')}>
            <Line>{booking.goods_description}</Line>
            <Line muted>
              {`${t(`cargo.${booking.cargo_category}`)} · ${Number(booking.weight_kg).toLocaleString()} kg · ${t('request.goods.quantityShort', { count: booking.quantity })}`}
            </Line>
            {booking.length_cm && booking.width_cm && booking.height_cm ? (
              <Line muted>{`${booking.length_cm} × ${booking.width_cm} × ${booking.height_cm} cm`}</Line>
            ) : null}
            <Line muted>
              {`${t('request.goods.photosShort', { count: booking.photos })} · ${t('booking.receipts', { count: booking.receipts })}`}
            </Line>
          </Section>

          <Section title={t('booking.route')}>
            <View style={styles.routeRow}>
              <Ionicons name="radio-button-on" size={14} color={Brand.coral} />
              <Line>{`${booking.pickup_city}, ${t(`region.${booking.pickup_region}`)}`}</Line>
            </View>
            {booking.pickup_directions ? <Line muted>{booking.pickup_directions}</Line> : null}
            <View style={styles.routeRow}>
              <Ionicons name="location" size={14} color={Brand.coral} />
              <Line>{`${booking.delivery_city}, ${t(`region.${booking.delivery_region}`)}`}</Line>
            </View>
            {booking.delivery_directions ? <Line muted>{booking.delivery_directions}</Line> : null}
            {booking.coords_missing && <Line muted>{t('booking.coordsMissing')}</Line>}
          </Section>

          <Section title={t('request.steps.schedule')}>
            <Line>{`${formatDay(booking.preferred_collection_date, i18n.language)} · ${t(`request.windows.${booking.preferred_window}`)}`}</Line>
            {booking.handling_notes ? <Line muted>{booking.handling_notes}</Line> : null}
            <Line muted>{t('request.schedule.noGuarantee')}</Line>
          </Section>
        </View>
      )}
    </AuthLayout>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <Text style={[styles.cardTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{title}</Text>
      {children}
    </View>
  );
}

function Line({ children, muted }: { children: string; muted?: boolean }) {
  const theme = useTheme();
  const type = useTypeface();
  return <Text style={[styles.small, styles.flexShrink, { color: muted ? theme.textSecondary : theme.text, fontFamily: type.body }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  block: { gap: 14 },
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  card: { borderRadius: 24, padding: 16, gap: 8 },
  cardTitle: { fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  small: { fontSize: 14, lineHeight: 20 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timeline: { gap: 8, marginTop: 4 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
