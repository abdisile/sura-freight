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

const locale = (lang: string) => (lang === 'am' ? 'am-ET' : lang === 'om' ? 'om-ET' : 'en-GB');

/** "16 Nov 2026" for a YYYY-MM-DD date, in the app language. */
export function formatDay(iso: string, lang: string): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "16 Nov 2026, 14:05" for a timestamp, in the app language. */
export function formatMoment(iso: string, lang: string): string {
  return new Date(iso).toLocaleString(locale(lang), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const styles = StyleSheet.create({
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  label: { fontSize: 12 },
});
