import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { BOOKING_STATUSES } from '@freight/shared';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { BookingMoney } from '@/components/booking-money';
import { BookingStatusChip, formatDay, formatMoment } from '@/components/booking-status';
import { BookingTracking } from '@/components/booking-tracking';
import { Button } from '@/components/button';
import { Screen } from '@/components/curved-header';
import { FormMessage } from '@/components/form-message';
import { Card, CardTitle, Enter, Skeleton } from '@/components/ui';
import { Palette } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useLiveRefresh } from '@/lib/realtime';
import { loadBooking, type BookingDetail } from '@/lib/shipments-api';

/** Customer booking detail: status and timeline, live position, price and payment, goods, route, schedule. */
export default function BookingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [showAll, setShowAll] = useState(false);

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

  const next = booking ? BOOKING_STATUSES[BOOKING_STATUSES.indexOf(booking.status) + 1] : undefined;

  return (
    <Screen
      back
      fallback="/customer"
      eyebrow={t('booking.title')}
      title={booking?.reference ?? t('booking.title')}
      headerExtra={
        booking ? (
          <View style={styles.headerExtra}>
            <BookingStatusChip status={booking.status} onDark />
            <Text style={[styles.headerBody, { fontFamily: type.body }]}>{t(`booking.statusBody.${booking.status}`)}</Text>
          </View>
        ) : null
      }
    >
      {failed && (
        <Card>
          <FormMessage tone="error">{t('errors.network')}</FormMessage>
          <Button label={t('onboarding.retry')} icon="refresh" onPress={load} />
        </Card>
      )}
      {!booking && !failed && (
        <Card>
          <Skeleton width="50%" height={18} />
          <Skeleton height={10} />
          <Skeleton width="70%" height={14} />
          <Skeleton width="60%" height={14} />
        </Card>
      )}
      {booking && (
        <>
          <Enter index={0}>
            <Card>
              <CardTitle icon="git-commit-outline" title={t('booking.statusTitle')} />
              <Milestones status={booking.status} />
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAll }} onPress={() => setShowAll((v) => !v)} style={styles.toggle}>
                <Text style={[styles.toggleText, { color: theme.primaryText, fontFamily: type.bodyBold }]}>{t(showAll ? 'mobile.booking.hideSteps' : 'mobile.booking.showSteps')}</Text>
                <Ionicons name={showAll ? 'chevron-up' : 'chevron-down'} size={16} color={theme.primaryText} />
              </Pressable>
              {showAll && (
              <Animated.View entering={FadeIn.duration(220).reduceMotion(ReduceMotion.System)} style={styles.timeline}>
                {booking.timeline.map((entry, i) => {
                  const current = i === booking.timeline.length - 1;
                  return (
                    <View key={`${entry.status}-${i}`} style={styles.step}>
                      <View style={styles.rail}>
                        {current ? <PulseDot color={theme.primary} /> : <View style={[styles.doneDot, { backgroundColor: theme.primary }]}><Ionicons name="checkmark" size={11} color="#FFFFFF" /></View>}
                        {(i < booking.timeline.length - 1 || next) && <View style={[styles.railLine, { backgroundColor: i < booking.timeline.length - 1 ? theme.primary : theme.line }]} />}
                      </View>
                      <View style={styles.stepText}>
                        <Text style={[styles.stepTitle, { color: theme.text, fontFamily: current ? type.bodyBold : type.bodyMedium }]}>{t(`booking.status.${entry.status}`)}</Text>
                        <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{formatMoment(entry.at, i18n.language)}</Text>
                      </View>
                    </View>
                  );
                })}
                {next && (
                  <View style={styles.step}>
                    <View style={styles.rail}>
                      <View style={[styles.nextDot, { borderColor: theme.line }]} />
                    </View>
                    <View style={styles.stepText}>
                      <Text style={[styles.stepTitle, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{t(`booking.status.${next}`)}</Text>
                      <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('mobile.booking.nextStep')}</Text>
                    </View>
                  </View>
                )}
              </Animated.View>
              )}
            </Card>
          </Enter>

          {/* These render nothing until their step is reached, so they are not wrapped (no empty gaps). */}
          <BookingTracking shipmentId={booking.id} status={booking.status} lastLocationAt={booking.last_location_at} />
          <BookingMoney shipmentId={booking.id} status={booking.status} reference={booking.reference} />

          <Enter index={3}>
            <Card>
              <CardTitle icon="cube-outline" title={t('request.steps.goods')} />
              <Text style={[styles.body, { color: theme.text, fontFamily: type.bodyMedium }]}>{booking.goods_description}</Text>
              <View style={styles.facts}>
                <Fact icon="shape-outline" label={t(`cargo.${booking.cargo_category}`)} />
                <Fact icon="weight-kilogram" label={`${Number(booking.weight_kg).toLocaleString()} kg`} />
                <Fact icon="package-variant" label={t('request.goods.quantityShort', { count: booking.quantity })} />
                {booking.length_cm && booking.width_cm && booking.height_cm ? (
                  <Fact icon="ruler-square" label={`${booking.length_cm} × ${booking.width_cm} × ${booking.height_cm} cm`} />
                ) : null}
                <Fact icon="image-multiple-outline" label={t('request.goods.photosShort', { count: booking.photos })} />
                <Fact icon="receipt" label={t('booking.receipts', { count: booking.receipts })} />
              </View>
            </Card>
          </Enter>

          <Enter index={4}>
            <Card>
              <CardTitle icon="map-outline" title={t('booking.route')} />
              <View style={styles.route}>
                <View style={styles.routeRail}>
                  <View style={[styles.pickupDot, { borderColor: theme.primary }]} />
                  <View style={[styles.dashed, { borderColor: theme.line }]} />
                  <Ionicons name="location" size={20} color={Palette.sun} />
                </View>
                <View style={styles.routeText}>
                  <Place
                    label={t('mobile.booking.pickup')}
                    title={`${booking.pickup_city}, ${t(`region.${booking.pickup_region}`)}`}
                    note={booking.pickup_directions}
                  />
                  <Place
                    label={t('mobile.booking.delivery')}
                    title={`${booking.delivery_city}, ${t(`region.${booking.delivery_region}`)}`}
                    note={booking.delivery_directions}
                  />
                </View>
              </View>
              {booking.coords_missing && (
                <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('booking.coordsMissing')}</Text>
              )}
            </Card>
          </Enter>

          <Enter index={5}>
            <Card>
              <CardTitle icon="calendar-outline" title={t('request.steps.schedule')} />
              <Text style={[styles.body, { color: theme.text, fontFamily: type.bodyBold }]}>
                {`${formatDay(booking.preferred_collection_date, i18n.language)} · ${t(`request.windows.${booking.preferred_window}`)}`}
              </Text>
              {booking.handling_notes ? <Text style={[styles.small, { color: theme.ink2, fontFamily: type.body }]}>{booking.handling_notes}</Text> : null}
              <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('request.schedule.noGuarantee')}</Text>
            </Card>
          </Enter>
        </>
      )}
    </Screen>
  );
}

const MILESTONES = [
  { key: 'booked', icon: 'clipboard-check-outline', from: 'submitted' },
  { key: 'paid', icon: 'credit-card-check-outline', from: 'paid' },
  { key: 'onTheWay', icon: 'truck-fast-outline', from: 'collected' },
  { key: 'delivered', icon: 'package-variant-closed-check', from: 'delivered' },
] as const;

/** Four milestones at a glance (like the reference's tracker): booked, paid, on the way, delivered. */
function Milestones({ status }: { status: (typeof BOOKING_STATUSES)[number] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const at = BOOKING_STATUSES.indexOf(status);
  const reached = MILESTONES.map((m) => at >= BOOKING_STATUSES.indexOf(m.from));
  const current = reached.lastIndexOf(true);
  return (
    <View style={styles.milestones} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: MILESTONES.length, now: current + 1 }}>
      {MILESTONES.map((m, i) => {
        const done = reached[i];
        const isCurrent = i === current && status !== 'settled' && status !== 'delivered';
        return (
          <View key={m.key} style={styles.milestone}>
            <View style={styles.milestoneRow}>
              <View style={[styles.milestoneLine, { backgroundColor: i === 0 ? 'transparent' : done ? theme.primary : theme.line }]} />
              <View style={[styles.milestoneDot, { backgroundColor: done ? theme.primary : theme.surface, borderColor: done ? theme.primary : theme.line }]}>
                {isCurrent ? <PulseDot color="#FFFFFF" /> : <MaterialCommunityIcons name={m.icon} size={16} color={done ? '#FFFFFF' : theme.textSecondary} />}
              </View>
              <View style={[styles.milestoneLine, { backgroundColor: i === MILESTONES.length - 1 ? 'transparent' : reached[i + 1] ? theme.primary : theme.line }]} />
            </View>
            <Text numberOfLines={2} style={[styles.milestoneText, { color: done ? theme.text : theme.textSecondary, fontFamily: done ? type.bodyBold : type.body }]}>
              {t(`mobile.booking.milestones.${m.key}`)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Soft pulsing dot for the current step. */
function PulseDot({ color }: { color: string }) {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!reduced) pulse.value = withRepeat(withTiming(1, { duration: 1400 }), -1, false);
  }, [pulse, reduced]);
  const halo = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - pulse.value), transform: [{ scale: 1 + pulse.value * 1.4 }] }));
  return (
    <View style={styles.pulseWrap}>
      <Animated.View style={[styles.halo, { backgroundColor: color }, halo]} />
      <View style={[styles.pulseCore, { backgroundColor: color }]} />
    </View>
  );
}

function Fact({ icon, label }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={[styles.fact, { backgroundColor: theme.primaryFaint }]}>
      <MaterialCommunityIcons name={icon} size={15} color={theme.primary} />
      <Text style={[styles.factText, { color: theme.text, fontFamily: type.bodyMedium }]}>{label}</Text>
    </View>
  );
}

function Place({ label, title, note }: { label: string; title: string; note?: string | null }): ReactNode {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={styles.place}>
      <Text style={[styles.placeLabel, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{label}</Text>
      <Text style={[styles.body, { color: theme.text, fontFamily: type.bodyBold }]}>{title}</Text>
      {note ? <Text style={[styles.small, { color: theme.ink2, fontFamily: type.body }]}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headerExtra: { gap: 8 },
  headerBody: { color: 'rgba(255,255,255,0.88)', fontSize: 14, lineHeight: 20 },
  small: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 15, lineHeight: 21 },
  timeline: { marginTop: 4 },
  milestones: { flexDirection: 'row', marginTop: 2 },
  milestone: { flex: 1, alignItems: 'center', gap: 6 },
  milestoneRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  milestoneLine: { flex: 1, height: 3 },
  milestoneDot: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  milestoneText: { fontSize: 12, textAlign: 'center', lineHeight: 16 },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 4 },
  toggleText: { fontSize: 13.5 },
  step: { flexDirection: 'row', gap: 12, minHeight: 50 },
  rail: { width: 22, alignItems: 'center' },
  railLine: { width: 2, flex: 1, marginVertical: 2, borderRadius: 1 },
  doneDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  nextDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderStyle: 'dashed' },
  pulseWrap: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 20, height: 20, borderRadius: 10 },
  pulseCore: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: '#FFFFFF' },
  stepText: { flex: 1, paddingBottom: 10, gap: 2 },
  stepTitle: { fontSize: 14.5 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999 },
  factText: { fontSize: 13 },
  route: { flexDirection: 'row', gap: 12 },
  routeRail: { alignItems: 'center', width: 20, paddingTop: 22 },
  pickupDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3 },
  dashed: { flex: 1, borderLeftWidth: 2, borderStyle: 'dashed', marginVertical: 4, minHeight: 24 },
  routeText: { flex: 1, gap: 16 },
  place: { gap: 2 },
  placeLabel: { fontSize: 12, letterSpacing: 0.4, textTransform: 'uppercase' },
});
