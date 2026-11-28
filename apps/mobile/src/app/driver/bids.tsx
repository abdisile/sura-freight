import { formatSantim } from '@freight/shared';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { formatDay } from '@/components/booking-status';
import { Screen } from '@/components/curved-header';
import { FormMessage } from '@/components/form-message';
import { NotificationBell } from '@/components/notification-bell';
import { Card, EmptyState, Enter, FactPill, PressableScale, RouteBlock, SkeletonList, StatusChip } from '@/components/ui';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { loadMyBids, type BidWithJob } from '@/lib/jobs-api';
import { useLiveRefresh } from '@/lib/realtime';

/** Driver "My bids": every bid with its outcome. Selected / not selected appear live. */
export default function MyBidsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session } = useAuth();
  const userId = session?.user.id;
  const [bids, setBids] = useState<BidWithJob[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setBids(await loadMyBids());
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
  useLiveRefresh(userId ? [{ table: 'bids', filter: `driver_id=eq.${userId}` }] : null, load);

  return (
    <Screen
      title={t('nav.driver.bids')}
      subtitle={t('mobile.driver.bidsSubtitle')}
      right={<NotificationBell onDark />}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
      {!bids && !failed && <SkeletonList />}
      {bids && bids.length === 0 && <EmptyState icon="pricetags-outline" title={t('jobs.noBids')} />}
      {bids?.map((item, index) => (
        <Enter key={item.id} index={index}>
          <PressableScale
            haptic={false}
            accessibilityLabel={`${item.job?.job_code ?? ''}, ${t(`jobs.bidStatus.${item.status}`)}`}
            onPress={() => router.push({ pathname: '/job/[id]', params: { id: item.job_post_id } })}
          >
            <Card style={item.status === 'selected' ? { borderColor: theme.primary, borderWidth: 2 } : undefined}>
              <View style={styles.row}>
                <Text style={[styles.code, { color: theme.textSecondary, fontFamily: type.bodyBold }]}>{item.job?.job_code}</Text>
                <StatusChip status={item.status} label={t(`jobs.bidStatus.${item.status}`)} />
              </View>
              {item.job && <RouteBlock from={item.job.pickup_city} to={item.job.delivery_city} />}
              <View style={styles.row}>
                <View>
                  <Text style={[styles.priceLabel, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{t('mobile.driver.yourPrice')}</Text>
                  <Text style={[styles.price, { color: theme.text, fontFamily: type.heading }]}>{formatSantim(item.price_santim)}</Text>
                </View>
                {item.job && (
                  <FactPill
                    icon="calendar-outline"
                    text={`${formatDay(item.job.collection_date, i18n.language)} · ${t(`request.windows.${item.job.collection_window}`)}`}
                  />
                )}
              </View>
            </Card>
          </PressableScale>
        </Enter>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  code: { fontSize: 13, letterSpacing: 0.6 },
  priceLabel: { fontSize: 12 },
  price: { fontSize: 20, letterSpacing: -0.3 },
});
