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
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.flex}>
        <FlatList
          data={bids ?? []}
          keyExtractor={(b) => b.id}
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
                <Text style={[styles.title, { color: theme.text, fontFamily: type.display }]}>{t('nav.driver.bids')}</Text>
                <NotificationBell />
              </View>
              {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
              {!bids && !failed && <ActivityIndicator color={theme.accent} />}
            </View>
          }
          ListEmptyComponent={
            bids ? (
              <View style={[styles.empty, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="pricetags-outline" size={36} color={theme.textSecondary} />
                <Text style={[styles.small, styles.center, { color: theme.textSecondary, fontFamily: type.body }]}>{t('jobs.noBids')}</Text>
              </View>
            ) : undefined
          }
          renderItem={({ item }) => {
            const strong = item.status === 'selected';
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/job/[id]', params: { id: item.job_post_id } })}
                style={({ pressed }) => [styles.card, { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.85 : 1 }]}
              >
                <View style={styles.row}>
                  <Text style={[styles.code, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{item.job?.job_code}</Text>
                  <View style={[styles.chip, { backgroundColor: strong ? Brand.coral : theme.backgroundSelected }]}>
                    <Text style={[styles.chipText, { color: strong ? Brand.navy : theme.text, fontFamily: type.bodyMedium }]}>{t(`jobs.bidStatus.${item.status}`)}</Text>
                  </View>
                </View>
                {item.job && (
                  <Text style={[styles.route, { color: theme.text, fontFamily: type.bodyBold }]}>
                    {item.job.pickup_city} → {item.job.delivery_city}
                  </Text>
                )}
                <Text style={[styles.price, { color: theme.text, fontFamily: type.bodyBold }]}>{formatSantim(item.price_santim)}</Text>
                {item.job && (
                  <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
                    {t('jobs.collectionOn', { date: formatDay(item.job.collection_date, i18n.language), window: t(`request.windows.${item.job.collection_window}`) })}
                  </Text>
                )}
              </Pressable>
            );
          }}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 20, gap: 12, paddingBottom: 40 },
  header: { gap: 12, marginBottom: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 40, lineHeight: 46, letterSpacing: -1 },
  card: { borderRadius: 24, padding: 16, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  code: { fontSize: 13, letterSpacing: 0.5 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  chipText: { fontSize: 12 },
  route: { fontSize: 17 },
  price: { fontSize: 20 },
  small: { fontSize: 13, lineHeight: 18 },
  center: { textAlign: 'center' },
  empty: { borderRadius: 24, padding: 24, gap: 12, alignItems: 'center' },
});
