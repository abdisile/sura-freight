import { Ionicons } from '@expo/vector-icons';
import { elapsedSince } from '@freight/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { formatMoment } from '@/components/booking-status';
import { Button } from '@/components/button';
import { useMinuteClock } from '@/lib/clock';
import { Card, CardTitle, FactPill } from '@/components/ui';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { getSupabase } from '@/lib/supabase';

type Position = { lat: number; lng: number; accuracy_m: number | null; recorded_at: string; is_stale: boolean };
const TRACKED = ['collected', 'in_transit', 'delivery_review'];

/**
 * Customer: the truck's latest real position while the goods are on the way (no driver identity).
 * Re-reads whenever the booking's last_location_at changes (heard live by the booking screen).
 * Shows the time of the position and marks it when it is not recent. Never a simulated position.
 */
export function BookingTracking({ shipmentId, status, lastLocationAt }: { shipmentId: string; status: string; lastLocationAt: string | null }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const now = useMinuteClock();
  const [position, setPosition] = useState<Position | null | undefined>(undefined);
  const tracked = TRACKED.includes(status);

  useEffect(() => {
    if (!tracked) return;
    getSupabase()
      .rpc('shipment_latest_location', { p_shipment_id: shipmentId })
      .then(({ data }) => setPosition(((data ?? [])[0] as Position) ?? null));
  }, [shipmentId, tracked, lastLocationAt]);

  if (!tracked || position === undefined) return null;
  const minutes = position ? Math.max(0, Math.round((now - new Date(position.recorded_at).getTime()) / 60_000)) : 0;
  // Stale is decided by the server; it is re-checked here as time passes without a new position.
  const stale = position ? position.is_stale || minutes >= 10 : false;
  // "Just now", "12 min ago", "5 h 12 min ago", "2 d 3 h ago" (not "312 min ago").
  const ago = position ? elapsedSince(position.recorded_at, now) : { days: 0, hours: 0, minutes: 0 };
  const agoText =
    minutes === 0
      ? t('tracking.justNow')
      : ago.days > 0
        ? t('tracking.daysAgo', { d: ago.days, h: ago.hours })
        : ago.hours > 0
          ? ago.minutes > 0
            ? t('tracking.hoursAgo', { h: ago.hours, m: ago.minutes })
            : t('tracking.hoursOnlyAgo', { h: ago.hours })
          : t('tracking.minutesAgo', { count: ago.minutes });

  const open = () => {
    if (!position) return;
    const { lat, lng } = position;
    void Linking.openURL(
      Platform.OS === 'ios' ? `maps://?q=${lat},${lng}` : Platform.OS === 'android' ? `geo:${lat},${lng}?q=${lat},${lng}` : `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=13/${lat}/${lng}`,
    );
  };

  return (
    <Card>
      <CardTitle
        icon="navigate-outline"
        title={t('tracking.customerTitle')}
        right={
          position ? (
            <View style={[styles.chip, { backgroundColor: stale ? theme.backgroundSelected : theme.successSoft }]}>
              <View style={[styles.chipDot, { backgroundColor: stale ? theme.textSecondary : theme.success }]} />
              <Text style={[styles.chipText, { color: stale ? theme.text : theme.success, fontFamily: type.bodyBold }]}>{t(stale ? 'tracking.stale' : 'tracking.live')}</Text>
            </View>
          ) : null
        }
      />
      {position ? (
        <>
          <View style={[styles.when, { backgroundColor: theme.primaryFaint }]}>
            <Ionicons name="time-outline" size={20} color={theme.primary} />
            <View style={styles.flex}>
              <Text style={[styles.ago, { color: theme.text, fontFamily: type.heading }]}>
                {agoText}
              </Text>
              <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{formatMoment(position.recorded_at, i18n.language)}</Text>
            </View>
          </View>
          <View style={styles.facts}>
            <FactPill icon="location-outline" text={`${position.lat}, ${position.lng}`} />
            {position.accuracy_m ? <FactPill icon="locate-outline" text={`±${Math.round(position.accuracy_m)} m`} /> : null}
          </View>
          {stale && <Text style={[styles.small, { color: theme.danger, fontFamily: type.body }]}>{t('tracking.staleBody')}</Text>}
          <Button label={t('assignment.openMaps')} icon="map-outline" iconPosition="left" variant="secondary" size="md" onPress={open} />
        </>
      ) : (
        <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('tracking.noPositionYet')}</Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  small: { fontSize: 13, lineHeight: 18 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontSize: 12 },
  when: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 14 },
  ago: { fontSize: 17, lineHeight: 22 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
