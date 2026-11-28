import { Ionicons } from '@expo/vector-icons';
import { formatSantim } from '@freight/shared';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatDay } from '@/components/booking-status';
import { FormMessage } from '@/components/form-message';
import { NotificationBell } from '@/components/notification-bell';
import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { loadMyAssignments, type MyAssignment } from '@/lib/jobs-api';
import { useLiveRefresh } from '@/lib/realtime';

/**
 * Driver "Deliveries": jobs the driver was selected for, with their own agreed price, advance and
 * balance (M5.7). Collection, tracking and delivery arrive with milestone 6. Live.
 */
export default function DriverDeliveriesScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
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
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.flex}>
        <FlatList
          data={items ?? []}
          keyExtractor={(a) => a.id}
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={theme.accent}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.titleRow}>
                <Text style={[styles.title, { color: theme.text, fontFamily: type.display }]}>{t('nav.driver.deliveries')}</Text>
                <NotificationBell />
              </View>
              {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
              {!items && !failed && <ActivityIndicator color={theme.accent} />}
            </View>
          }
          ListEmptyComponent={
            items ? (
              <View style={[styles.empty, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="navigate-outline" size={36} color={theme.textSecondary} />
                <Text style={[styles.small, styles.center, { color: theme.textSecondary, fontFamily: type.body }]}>{t('deliveries.empty')}</Text>
              </View>
            ) : undefined
          }
          renderItem={({ item }) => {
            const m = item.money;
            const advancePaid = !!m?.advance_paid_at;
            const step = item.bookingStatus;
            const strong = advancePaid || step === 'delivered' || step === 'settled';
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: item.id } })}
                style={({ pressed }) => [styles.card, { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.85 : 1 }]}
              >
                <View style={styles.between}>
                  <Text style={[styles.code, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{item.job?.job_code}</Text>
                  <View style={[styles.chip, { backgroundColor: strong ? Brand.coral : theme.backgroundSelected }]}>
                    <Text style={[styles.chipText, { color: strong ? Brand.navy : theme.text, fontFamily: type.bodyMedium }]}>
                      {step && step !== 'advance_paid' && step !== 'paid' && advancePaid ? t(`assignment.chips.${step}`) : t(advancePaid ? 'deliveries.readySoon' : 'deliveries.waitingPayment')}
                    </Text>
                  </View>
                </View>
                {item.job && (
                  <>
                    <Text style={[styles.route, { color: theme.text, fontFamily: type.bodyBold }]}>
                      {item.job.pickup_city} → {item.job.delivery_city}
                    </Text>
                    <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
                      {t('jobs.collectionOn', { date: formatDay(item.job.collection_date, i18n.language), window: t(`request.windows.${item.job.collection_window}`) })}
                    </Text>
                  </>
                )}
                {m && (
                  <View style={[styles.money, { borderTopColor: theme.backgroundSelected }]}>
                    <Line label={t('deliveries.agreedPrice')} value={formatSantim(m.agreed_driver_price_santim)} strong />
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
                <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
                  {t(advancePaid ? 'deliveries.openForDetails' : 'deliveries.nextPayment')}
                </Text>
              </Pressable>
            );
          }}
        />
      </SafeAreaView>
    </View>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={styles.between}>
      <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{label}</Text>
      <Text style={[strong ? styles.strong : styles.small, styles.right, { color: theme.text, fontFamily: strong ? type.bodyBold : type.bodyMedium }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 20, gap: 12, paddingBottom: 40 },
  header: { gap: 12, marginBottom: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 40, lineHeight: 46, letterSpacing: -1 },
  card: { borderRadius: 24, padding: 16, gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  code: { fontSize: 13, letterSpacing: 0.5 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  chipText: { fontSize: 12 },
  route: { fontSize: 18 },
  money: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 6 },
  small: { fontSize: 13, lineHeight: 18 },
  strong: { fontSize: 17 },
  right: { flexShrink: 1, textAlign: 'right' },
  center: { textAlign: 'center' },
  empty: { borderRadius: 24, padding: 24, gap: 12, alignItems: 'center' },
});
