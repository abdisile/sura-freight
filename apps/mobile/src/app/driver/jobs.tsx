import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { FormMessage } from '@/components/form-message';
import { JobCard, useMinuteClock } from '@/components/job-card';
import { NotificationBell } from '@/components/notification-bell';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { loadDriverStanding, loadJobBoard, type Job } from '@/lib/jobs-api';
import { useLiveRefresh } from '@/lib/realtime';

/** Driver "Jobs": open jobs this driver qualifies for. New jobs appear live. */
export default function DriverJobsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session } = useAuth();
  const userId = session?.user.id;
  const now = useMinuteClock();
  const [state, setState] = useState<{ jobs: Job[]; bidJobIds: Set<string>; approved: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const [board, standing] = await Promise.all([loadJobBoard(), loadDriverStanding(userId)]);
      setState({ ...board, approved: standing.eligible });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useLiveRefresh(
    userId
      ? [{ table: 'job_posts' }, { table: 'bids', filter: `driver_id=eq.${userId}` }, { table: 'driver_profiles', filter: `user_id=eq.${userId}` }]
      : null,
    load,
  );

  const jobs = state?.jobs.filter((j) => new Date(j.bid_deadline).getTime() > now) ?? [];

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.flex}>
        <FlatList
          data={state?.approved ? jobs : []}
          keyExtractor={(j) => j.id}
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
                <Text style={[styles.title, { color: theme.text, fontFamily: type.display }]}>{t('nav.driver.jobs')}</Text>
                <NotificationBell />
              </View>
              {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
              {!state && !failed && <ActivityIndicator color={theme.accent} />}
              {state && state.approved && jobs.length > 0 && (
                <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('jobs.boardHint')}</Text>
              )}
            </View>
          }
          ListEmptyComponent={
            state ? (
              <View style={[styles.empty, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name={state.approved ? 'briefcase-outline' : 'shield-checkmark-outline'} size={36} color={theme.textSecondary} />
                <Text style={[styles.emptyTitle, { color: theme.text, fontFamily: type.bodyBold }]}>
                  {t(state.approved ? 'jobs.emptyTitle' : 'jobs.notApprovedTitle')}
                </Text>
                <Text style={[styles.small, styles.center, { color: theme.textSecondary, fontFamily: type.body }]}>
                  {t(state.approved ? 'jobs.emptyBody' : 'jobs.notApprovedBody')}
                </Text>
                {!state.approved && <Button label={t('nav.driver.status')} icon="arrow-forward" onPress={() => router.navigate('/driver')} />}
              </View>
            ) : undefined
          }
          renderItem={({ item }) => (
            <JobCard job={item} bid={state?.bidJobIds.has(item.id) ?? false} now={now} onPress={() => router.push({ pathname: '/job/[id]', params: { id: item.id } })} />
          )}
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
  small: { fontSize: 13, lineHeight: 18 },
  center: { textAlign: 'center' },
  empty: { borderRadius: 24, padding: 24, gap: 12, alignItems: 'center' },
  emptyTitle: { fontSize: 18 },
});
