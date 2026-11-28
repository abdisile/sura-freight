import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/button';
import { Screen } from '@/components/curved-header';
import { FormMessage } from '@/components/form-message';
import { JobCard, useMinuteClock } from '@/components/job-card';
import { NotificationBell } from '@/components/notification-bell';
import { EmptyState, Enter, SkeletonList } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { greetingKey } from '@/lib/greeting';
import { loadDriverStanding, loadJobBoard, type Job } from '@/lib/jobs-api';
import { useLiveRefresh } from '@/lib/realtime';

/** Driver "Jobs": open jobs this driver qualifies for. New jobs appear live. */
export default function DriverJobsScreen() {
  const { t } = useTranslation();
  const { session, profile } = useAuth();
  const firstName = profile?.full_name?.trim().split(/\s+/)[0];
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
    <Screen
      eyebrow={firstName ? t(greetingKey(), { name: firstName }) : t(`${greetingKey()}Plain`)}
      title={t('nav.driver.jobs')}
      subtitle={state?.approved && jobs.length > 0 ? t('jobs.boardHint') : undefined}
      right={<NotificationBell onDark />}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
      {!state && !failed && <SkeletonList />}
      {state && (!state.approved || jobs.length === 0) && (
        <EmptyState
          icon={state.approved ? 'briefcase-outline' : 'shield-checkmark-outline'}
          title={t(state.approved ? 'jobs.emptyTitle' : 'jobs.notApprovedTitle')}
          body={t(state.approved ? 'jobs.emptyBody' : 'jobs.notApprovedBody')}
          action={!state.approved ? <Button label={t('nav.driver.status')} icon="arrow-forward" size="md" fullWidth={false} onPress={() => router.navigate('/driver')} /> : undefined}
        />
      )}
      {state?.approved &&
        jobs.map((item, index) => (
          <Enter key={item.id} index={index}>
            <JobCard job={item} bid={state.bidJobIds.has(item.id)} now={now} onPress={() => router.push({ pathname: '/job/[id]', params: { id: item.id } })} />
          </Enter>
        ))}
    </Screen>
  );
}
