import { formatSantim } from '@freight/shared';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { formatDay } from '@/components/booking-status';
import { Screen } from '@/components/curved-header';
import { FormMessage } from '@/components/form-message';
import { NotificationBell } from '@/components/notification-bell';
import { Card, Divider, EmptyState, Enter, FactPill, PressableScale, RouteBlock, SkeletonList, StatusChip } from '@/components/ui';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { loadMyAssignments, type MyAssignment } from '@/lib/jobs-api';
import { useLiveRefresh } from '@/lib/realtime';

/**
 * Driver "Deliveries": jobs the driver was selected for, with their own agreed price, advance and
 * balance (never the fee or the customer total). Live.
 */
export default function DriverDeliveriesScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const face = useTypeface();
  const { session } = useAuth();
  const userId = session?.user.id;
  const [items, setItems] = useState<MyAssignment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems(await loadMyAssignments());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useLiveRefresh(
    userId ? [{ table: 'assignments', filter: `driver_id=eq.${userId}` }, { table: 'payouts', filter: `driver_id=eq.${userId}` }] : null,
    load,
  );

  return (
    <Screen
      title={t('nav.driver.deliveries')}
      subtitle={t('mobile.driver.deliveriesSubtitle')}
      right={<NotificationBell onDark />}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
      {!items && !failed && <SkeletonList />}
      {items && items.length === 0 && <EmptyState icon="navigate-outline" title={t('deliveries.empty')} />}
      {items?.map((item, index) => {
        const m = item.money;
        const advancePaid = !!m?.advance_paid_at;
        const step = item.bookingStatus;
        const label =
          step && step !== 'advance_paid' && step !== 'paid' && advancePaid ? t(`assignment.chips.${step}`) : t(advancePaid ? 'deliveries.readySoon' : 'deliveries.waitingPayment');
        return (
          <Enter key={item.id} index={index}>
            <PressableScale haptic={false} accessibilityLabel={`${item.job?.job_code ?? ''}, ${label}`} onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: item.id } })}>
              <Card>
                <View style={styles.between}>
                  <Text style={[styles.code, { color: theme.textSecondary, fontFamily: face.bodyBold }]}>{item.job?.job_code}</Text>
                  <StatusChip status={advancePaid ? (step ?? 'advance_paid') : 'awaiting_payment'} label={label} />
                </View>
                {item.job && (
                  <>
                    <RouteBlock from={item.job.pickup_city} to={item.job.delivery_city} size={17} />
                    <View style={styles.facts}>
                      <FactPill
                        icon="calendar-outline"
                        text={t('jobs.collectionOn', { date: formatDay(item.job.collection_date, i18n.language), window: t(`request.windows.${item.job.collection_window}`) })}
                      />
                    </View>
                  </>
                )}
                {m && (
                  <View style={[styles.money, { backgroundColor: theme.primaryFaint }]}>
                    <Line label={t('deliveries.agreedPrice')} value={formatSantim(m.agreed_driver_price_santim)} strong />
                    <Divider />
                    <Line
                      label={t('deliveries.advance')}
                      value={
                        m.advance_santim == null
                          ? t('deliveries.notSetYet')
                          : advancePaid
                            ? t('deliveries.paidOn', { amount: formatSantim(m.advance_santim), date: formatDay(m.advance_paid_at!, i18n.language) })
                            : t('deliveries.notPaidYet', { amount: formatSantim(m.advance_santim) })
                      }
                    />
                    <Line label={t('deliveries.balance')} value={m.balance_santim == null ? t('deliveries.notSetYet') : t('deliveries.balanceAfter', { amount: formatSantim(m.balance_santim) })} />
                  </View>
                )}
                <Text style={[styles.small, { color: theme.textSecondary, fontFamily: face.body }]}>{t(advancePaid ? 'deliveries.openForDetails' : 'deliveries.nextPayment')}</Text>
              </Card>
            </PressableScale>
          </Enter>
        );
      })}
    </Screen>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const theme = useTheme();
  const face = useTypeface();
  return (
    <View style={styles.between}>
      <Text style={[styles.small, { color: theme.textSecondary, fontFamily: face.body }]}>{label}</Text>
      <Text style={[strong ? styles.strong : styles.small, styles.right, { color: theme.text, fontFamily: strong ? face.heading : face.bodyMedium }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  code: { fontSize: 13, letterSpacing: 0.6 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  money: { borderRadius: 12, padding: 12, gap: 6 },
  small: { fontSize: 13, lineHeight: 18 },
  strong: { fontSize: 17 },
  right: { flexShrink: 1, textAlign: 'right' },
});
