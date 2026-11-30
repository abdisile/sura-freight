import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { bookingProgress, BookingStatusChip, FINISHED, formatDay } from '@/components/booking-status';
import { PressableScale, ProgressBar } from '@/components/ui';
import { cardShadow, toneColors, toneOf } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import type { BookingSummary } from '@/lib/shipments-api';

type Glyph = keyof typeof MaterialCommunityIcons.glyphMap;

/** A symbol per stage, tinted by who acts next (the same colours as the status chip). */
const STAGE_ICON: Record<string, Glyph> = {
  submitted: 'clipboard-text-clock-outline',
  under_review: 'clipboard-text-clock-outline',
  bidding_open: 'account-search-outline',
  driver_selected: 'account-check-outline',
  quoted: 'tag-outline',
  awaiting_payment: 'cash-clock',
  payment_review: 'cash-clock',
  paid: 'cash-check',
  advance_paid: 'cash-check',
  collected: 'truck-check-outline',
  in_transit: 'truck-fast-outline',
  delivery_review: 'clipboard-check-outline',
  delivered: 'package-variant-closed-check',
  settled: 'package-variant-closed-check',
};

/** One booking in a list: stage icon, route, reference and collection day, progress and status. */
export function BookingRow({ booking, onPress }: { booking: BookingSummary; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const colors = toneColors(toneOf(booking.status), theme);
  const done = FINISHED.includes(booking.status);
  return (
    <PressableScale accessibilityLabel={`${booking.reference}, ${booking.pickup_city} → ${booking.delivery_city}, ${t(`booking.status.${booking.status}`)}`} onPress={onPress}>
      <View style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
        <View style={[styles.tile, { backgroundColor: colors.bg }]}>
          <MaterialCommunityIcons name={STAGE_ICON[booking.status] ?? 'package-variant'} size={22} color={colors.fg} />
        </View>
        <View style={styles.body}>
          <View style={styles.top}>
            <Text numberOfLines={1} style={[styles.route, { color: theme.text, fontFamily: type.bodyBold }]}>
              {`${booking.pickup_city} → ${booking.delivery_city}`}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
          </View>
          <Text numberOfLines={1} style={[styles.meta, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>
            {`${booking.reference} · ${formatDay(booking.preferred_collection_date, i18n.language)}`}
          </Text>
          <View style={styles.bottom}>
            <View style={styles.flex}>
              <ProgressBar value={bookingProgress(booking.status)} color={done ? theme.success : undefined} />
            </View>
            <BookingStatusChip status={booking.status} />
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 12, borderRadius: 18, borderWidth: 1, padding: 14 },
  tile: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 5 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  route: { flex: 1, fontSize: 15.5 },
  meta: { fontSize: 12.5, letterSpacing: 0.2 },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
});
