import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { formatMoment } from '@/components/booking-status';
import { Button } from '@/components/button';
import { useMinuteClock } from '@/components/job-card';
import { cardShadow } from '@/constants/theme';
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

  const open = () => {
    if (!position) return;
    const { lat, lng } = position;
    void Linking.openURL(
      Platform.OS === 'ios' ? `maps://?q=${lat},${lng}` : Platform.OS === 'android' ? `geo:${lat},${lng}?q=${lat},${lng}` : `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=13/${lat}/${lng}`,
    );
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
      <View style={styles.row}>
        <Ionicons name="navigate" size={18} color={theme.primary} />
        <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t('tracking.customerTitle')}</Text>
        {position && (
          <View style={[styles.chip, { backgroundColor: stale ? theme.backgroundSelected : theme.primary }]}>
            <Text style={[styles.chipText, { color: stale ? theme.text : theme.onPrimary, fontFamily: type.bodyMedium }]}>{t(stale ? 'tracking.stale' : 'tracking.live')}</Text>
          </View>
        )}
      </View>
      {position ? (
        <>
          <Text style={[styles.small, { color: theme.text, fontFamily: type.bodyMedium }]}>
            {minutes === 0 ? t('tracking.justNow') : t('tracking.minutesAgo', { count: minutes })} · {formatMoment(position.recorded_at, i18n.language)}
          </Text>
          <Text selectable style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
            {`${position.lat}, ${position.lng}`}
            {position.accuracy_m ? ` · ±${Math.round(position.accuracy_m)} m` : ''}
          </Text>
          {stale && <Text style={[styles.small, { color: theme.danger, fontFamily: type.body }]}>{t('tracking.staleBody')}</Text>}
          <Button label={t('assignment.openMaps')} icon="map-outline" iconPosition="left" variant="secondary" size="md" onPress={open} />
        </>
      ) : (
        <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('tracking.noPositionYet')}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, flex: 1 },
  small: { fontSize: 13, lineHeight: 18 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  chipText: { fontSize: 12 },
});
