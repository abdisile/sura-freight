import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { ListScreen } from '@/components/curved-header';
import { FormMessage } from '@/components/form-message';
import { Segmented } from '@/components/home';
import { JobRow } from '@/components/job-card';
import { NotificationBell } from '@/components/notification-bell';
import { EmptyState, Enter, SkeletonList } from '@/components/ui';
import { cardShadow } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { useMinuteClock } from '@/lib/clock';
import { loadDriverStanding, loadJobBoard, type Job } from '@/lib/jobs-api';
import { useLiveRefresh } from '@/lib/realtime';

type Sort = 'closing' | 'collection' | 'heaviest';

const SORTERS: Record<Sort, (a: Job, b: Job) => number> = {
  closing: (a, b) => a.bid_deadline.localeCompare(b.bid_deadline),
  collection: (a, b) => a.collection_date.localeCompare(b.collection_date) || a.bid_deadline.localeCompare(b.bid_deadline),
  heaviest: (a, b) => Number(b.weight_kg) - Number(a.weight_kg),
};

/**
 * Driver "Jobs": open jobs this driver qualifies for, as a long, smooth list (only the rows on screen
 * are drawn). Search by city, goods or job code; sort by closing time, collection day or weight. Each
 * row counts down live, and a job leaves the list the moment its bidding closes. New jobs appear live.
 */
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
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('closing');
  const [closed, setClosed] = useState<Set<string>>(() => new Set());

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const [board, standing] = await Promise.all([loadJobBoard(), loadDriverStanding(userId)]);
      setState({ ...board, approved: standing.eligible });
      setClosed(new Set());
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

  const all = useMemo(() => (state?.jobs ?? []).filter((j) => !closed.has(j.id) && new Date(j.bid_deadline).getTime() > now), [state, closed, now]);
  const jobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matching = q
      ? all.filter((j) => [j.pickup_city, j.delivery_city, j.goods_summary, j.job_code, t(`cargo.${j.cargo_category}`)].some((v) => v.toLowerCase().includes(q)))
      : all;
    return [...matching].sort(SORTERS[sort]);
  }, [all, query, sort, t]);
  const approved = !!state?.approved;

  const top = (
    <>
      {approved && all.length > 0 && (
        <View style={styles.tools}>
          <View style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
            <Ionicons name="search" size={18} color={theme.textSecondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('mobile.jobs.searchPlaceholder')}
              placeholderTextColor={theme.textSecondary}
              accessibilityLabel={t('mobile.jobs.searchPlaceholder')}
              returnKeyType="search"
              autoCorrect={false}
              style={[styles.input, { color: theme.text, fontFamily: type.body }]}
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('mobile.jobs.clearSearch')} hitSlop={10} onPress={() => setQuery('')}>
                <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
              </Pressable>
            ) : null}
          </View>
          <Segmented<Sort>
            value={sort}
            onChange={setSort}
            options={(['closing', 'collection', 'heaviest'] as Sort[]).map((value) => ({ value, label: t(`mobile.jobs.sort.${value}`) }))}
          />
        </View>
      )}
      {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
      {!state && !failed && <SkeletonList />}
    </>
  );

  return (
    <ListScreen
      title={t('nav.driver.jobs')}
      subtitle={state ? (approved ? t('mobile.jobs.count', { count: all.length }) : undefined) : undefined}
      right={<NotificationBell onDark />}
      top={top}
      data={approved ? jobs : []}
      keyExtractor={(item) => item.id}
      extraData={state?.bidJobIds}
      renderItem={(item, index) => {
        const row = (
          <JobRow
            job={item}
            bid={!!state?.bidJobIds.has(item.id)}
            onPress={() => router.push({ pathname: '/job/[id]', params: { id: item.id } })}
            onExpire={() => setClosed((prev) => new Set(prev).add(item.id))}
          />
        );
        return index < 8 ? <Enter index={index}>{row}</Enter> : row;
      }}
      empty={
        state ? (
          !approved ? (
            <EmptyState
              icon="shield-checkmark-outline"
              title={t('jobs.notApprovedTitle')}
              body={t('jobs.notApprovedBody')}
              action={<Button label={t('mobile.nav.home')} icon="arrow-forward" size="md" fullWidth={false} onPress={() => router.navigate('/driver')} />}
            />
          ) : all.length === 0 ? (
            <EmptyState icon="briefcase-outline" title={t('jobs.emptyTitle')} body={t('jobs.emptyBody')} />
          ) : (
            <EmptyState icon="search-outline" title={t('mobile.jobs.noMatches')} action={<Button label={t('mobile.jobs.clearSearch')} variant="secondary" size="md" fullWidth={false} onPress={() => setQuery('')} />} />
          )
        ) : undefined
      }
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    />
  );
}

const styles = StyleSheet.create({
  tools: { gap: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, minHeight: 50 },
  input: { flex: 1, fontSize: 15, paddingVertical: 12 },
});
