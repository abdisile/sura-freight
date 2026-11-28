import type { BookingStatus } from '@freight/shared';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';

const DONE: BookingStatus[] = ['delivered', 'settled'];
const NEEDS_CUSTOMER: BookingStatus[] = ['quoted', 'awaiting_payment'];

/** Short, customer-friendly status label. Statuses that need the customer stand out in coral. */
export function BookingStatusChip({ status }: { status: BookingStatus }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const strong = NEEDS_CUSTOMER.includes(status) || DONE.includes(status);
  return (
    <View style={[styles.chip, { backgroundColor: strong ? Brand.coral : theme.backgroundSelected }]}>
      <Text style={[styles.label, { color: strong ? Brand.navy : theme.text, fontFamily: type.bodyMedium }]}>{t(`booking.status.${status}`)}</Text>
    </View>
  );
}

// Dates and times: one shared implementation for the app and the website (D-47, Ethiopian time).
export { formatDay, formatMoment } from '@freight/shared';

const styles = StyleSheet.create({
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  label: { fontSize: 12 },
});
