import { timeLeft } from '@freight/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { formatDay } from '@/components/booking-status';
import { Card, FactPill, PressableScale, RouteBlock, StatusChip } from '@/components/ui';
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
  const left = timeLeft(job.bid_deadline, now);
  const soon = !!left && left.days === 0 && left.hours < 6;
  return (
    <PressableScale accessibilityLabel={`${job.job_code}, ${job.pickup_city} → ${job.delivery_city}`} onPress={onPress} haptic={false}>
      <Card>
        <View style={styles.row}>
          <Text style={[styles.code, { color: theme.textSecondary, fontFamily: type.bodyBold }]}>{job.job_code}</Text>
          {bid ? <StatusChip tone="done" label={t('jobs.youBid')} /> : <StatusChip tone={soon ? 'problem' : 'waiting'} label={deadline} />}
        </View>
        <RouteBlock from={job.pickup_city} to={job.delivery_city} size={17} />
        <Text numberOfLines={2} style={[styles.small, { color: theme.ink2, fontFamily: type.body }]}>{job.goods_summary}</Text>
        <View style={styles.facts}>
          <FactPill icon="barbell-outline" text={`${Number(job.weight_kg).toLocaleString()} kg`} />
          <FactPill icon="calendar-outline" text={`${formatDay(job.collection_date, i18n.language)} · ${t(`request.windows.${job.collection_window}`)}`} />
          {job.approx_distance_km ? <FactPill icon="navigate-outline" text={`~${job.approx_distance_km} km`} /> : null}
        </View>
      </Card>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  code: { fontSize: 13, letterSpacing: 0.6 },
  small: { fontSize: 13.5, lineHeight: 19 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
