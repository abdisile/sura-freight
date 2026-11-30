import { Ionicons } from '@expo/vector-icons';
import { timeLeft } from '@freight/shared';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Palette } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useSecondClock } from '@/lib/clock';

// Bidding deadlines (D-24: staff set one per job, 24 hours by default) count down live, second by
// second. Under an hour left they turn red; at zero the job closes and onExpire lets the list drop it.
const HOUR = 3_600_000;

function parts(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(total / 86_400), h: Math.floor((total % 86_400) / 3600), m: Math.floor((total % 3600) / 60), s: total % 60 };
}
const two = (n: number) => String(n).padStart(2, '0');

/** "23:44:12", or "2 d 04:10:05" with more than a day left. */
export function useCountdownText(ms: number): string {
  const { t } = useTranslation();
  const { d, h, m, s } = parts(ms);
  const clock = `${two(h)}:${two(m)}:${two(s)}`;
  return d > 0 ? `${t('mobile.jobs.days', { count: d })} ${clock}` : clock;
}

/** "Closes in 23 h 44 min": a calm label for screen readers (the ticking digits are not read out). */
export function useDeadlineLabel(deadline: string, now: number): string {
  const { t } = useTranslation();
  const left = timeLeft(deadline, now);
  if (!left) return t('jobs.closed');
  return left.days > 0 ? t('jobs.closesInDays', { d: left.days, h: left.hours }) : t('jobs.closesInHours', { h: left.hours, m: left.minutes });
}

/** Calls onExpire once, when the deadline passes while the component is on screen. */
function useExpiry(expired: boolean, onExpire?: () => void) {
  const callback = useRef(onExpire);
  useEffect(() => {
    callback.current = onExpire;
  });
  useEffect(() => {
    if (expired) callback.current?.();
  }, [expired]);
}

/** Live countdown chip for job lists. */
export function DeadlineChip({ deadline, onExpire }: { deadline: string; onExpire?: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const now = useSecondClock();
  const ms = new Date(deadline).getTime() - now;
  const text = useCountdownText(ms);
  const a11y = useDeadlineLabel(deadline, now);
  useExpiry(ms <= 0, onExpire);

  const urgent = ms < HOUR;
  const colors = ms <= 0 ? { bg: theme.backgroundSelected, fg: theme.textSecondary } : urgent ? { bg: theme.dangerSoft, fg: theme.danger } : { bg: theme.sunSoft, fg: '#92400E' };
  return (
    <View accessible accessibilityLabel={a11y} style={[styles.chip, { backgroundColor: colors.bg }]}>
      <Ionicons name={ms <= 0 ? 'lock-closed-outline' : 'time-outline'} size={13} color={colors.fg} />
      <Text style={[styles.chipText, { color: colors.fg, fontFamily: type.bodyBold }]}>{ms <= 0 ? t('jobs.closed') : text}</Text>
    </View>
  );
}

/** Large countdown for the job page: hours, minutes and seconds in boxes. */
export function BigCountdown({ deadline, onExpire }: { deadline: string; onExpire?: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const now = useSecondClock();
  const ms = new Date(deadline).getTime() - now;
  const a11y = useDeadlineLabel(deadline, now);
  useExpiry(ms <= 0, onExpire);

  if (ms <= 0) {
    return (
      <View style={[styles.big, { backgroundColor: theme.backgroundSelected }]}>
        <Ionicons name="lock-closed" size={20} color={theme.textSecondary} />
        <Text style={[styles.bigTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{t('mobile.jobs.closedTitle')}</Text>
      </View>
    );
  }
  const urgent = ms < HOUR;
  const { d, h, m, s } = parts(ms);
  const fg = urgent ? theme.danger : '#92400E';
  const units: [number, string][] = [
    ...(d > 0 ? ([[d, t('mobile.jobs.unitDays')]] as [number, string][]) : []),
    [h, t('mobile.jobs.unitHours')],
    [m, t('mobile.jobs.unitMinutes')],
    [s, t('mobile.jobs.unitSeconds')],
  ];
  return (
    <View accessible accessibilityLabel={a11y} style={[styles.big, { backgroundColor: urgent ? theme.dangerSoft : theme.sunSoft }]}>
      <View style={styles.bigHead}>
        <Ionicons name="hourglass-outline" size={16} color={fg} />
        <Text style={[styles.bigTitle, { color: fg, fontFamily: type.bodyBold }]}>{t('mobile.jobs.closesInTitle')}</Text>
      </View>
      <View style={styles.boxes}>
        {units.map(([value, label]) => (
          <View key={label} style={[styles.box, { backgroundColor: theme.surface }]}>
            <Text style={[styles.boxValue, { color: urgent ? theme.danger : theme.text, fontFamily: type.heading }]}>{two(value)}</Text>
            <Text style={[styles.boxLabel, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  chipText: { fontSize: 12, fontVariant: ['tabular-nums'] },
  big: { borderRadius: 18, padding: 14, gap: 10, alignItems: 'center' },
  bigHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bigTitle: { fontSize: 14 },
  boxes: { flexDirection: 'row', gap: 8 },
  box: { minWidth: 64, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center', borderWidth: 1, borderColor: Palette.line },
  boxValue: { fontSize: 24, lineHeight: 30, fontVariant: ['tabular-nums'] },
  boxLabel: { fontSize: 11.5 },
});
