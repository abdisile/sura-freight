import { Ionicons } from '@expo/vector-icons';
import { timeLeft } from '@freight/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDay } from '@/components/booking-status';
import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import type { Job } from '@/lib/jobs-api';

/** Re-renders every minute so countdowns stay current. */
export function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** "Closes in 5 h 20 min" / "Closed". */
export function useDeadlineLabel(deadline: string, now: number): string {
  const { t } = useTranslation();
  const left = timeLeft(deadline, now);
  if (!left) return t('jobs.closed');
  return left.days > 0 ? t('jobs.closesInDays', { d: left.days, h: left.hours }) : t('jobs.closesInHours', { h: left.hours, m: left.minutes });
}

export function JobCard({ job, bid, now, onPress }: { job: Job; bid: boolean; now: number; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const deadline = useDeadlineLabel(job.bid_deadline, now);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={styles.row}>
        <Text style={[styles.code, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{job.job_code}</Text>
        {bid ? (
          <View style={[styles.badge, { backgroundColor: Brand.coral }]}>
            <Text style={[styles.badgeText, { color: Brand.navy, fontFamily: type.bodyMedium }]}>{t('jobs.youBid')}</Text>
          </View>
        ) : (
          <Text style={[styles.small, { color: theme.accentText, fontFamily: type.bodyMedium }]}>{deadline}</Text>
        )}
      </View>
      <View style={styles.route}>
        <Text numberOfLines={1} style={[styles.city, { color: theme.text, fontFamily: type.bodyBold }]}>{job.pickup_city}</Text>
        <Ionicons name="arrow-forward" size={16} color={theme.textSecondary} />
        <Text numberOfLines={1} style={[styles.city, { color: theme.text, fontFamily: type.bodyBold }]}>{job.delivery_city}</Text>
      </View>
      <Text numberOfLines={2} style={[styles.small, { color: theme.text, fontFamily: type.body }]}>{job.goods_summary}</Text>
      <View style={styles.facts}>
        <Fact icon="barbell-outline" text={`${Number(job.weight_kg).toLocaleString()} kg`} />
        <Fact icon="calendar-outline" text={`${formatDay(job.collection_date, i18n.language)} · ${t(`request.windows.${job.collection_window}`)}`} />
        {job.approx_distance_km ? <Fact icon="navigate-outline" text={`~${job.approx_distance_km} km`} /> : null}
      </View>
    </Pressable>
  );
}

function Fact({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={14} color={theme.textSecondary} />
      <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, padding: 16, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  code: { fontSize: 13, letterSpacing: 0.5 },
  route: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  city: { fontSize: 18, flexShrink: 1 },
  small: { fontSize: 13, lineHeight: 18 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12 },
});
