import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Button } from '@/components/button';
import { Screen } from '@/components/curved-header';
import { FormMessage } from '@/components/form-message';
import { NotificationBell } from '@/components/notification-bell';
import { JobCard, useMinuteClock } from '@/components/job-card';
import { Card, CardTitle, Divider, Enter, IconTile, PressableScale, SectionTitle, SkeletonList, StatCard, StatusChip } from '@/components/ui';
import { Palette } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { canEdit, detailsComplete, documentsComplete, loadRegistration, submitForReview, type Registration } from '@/lib/driver-api';
import { greetingKey } from '@/lib/greeting';
import { loadJobBoard, loadMyAssignments, loadMyBids, type BidWithJob, type Job, type MyAssignment } from '@/lib/jobs-api';
import { useLiveRefresh } from '@/lib/realtime';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Driver Home (first tab). Before approval: the registration steps and progress. Once approved the
 * status shrinks to a badge in the header and the screen shows work: the current job, new jobs, stats.
 */
export default function DriverHomeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session, profile: me } = useAuth();
  const userId = session?.user.id;

  const [data, setData] = useState<Registration | null>(null);
  const [work, setWork] = useState<{ bids: BidWithJob[]; assignments: MyAssignment[]; jobs: Job[]; bidJobIds: Set<string> } | null>(null);
  const now = useMinuteClock();
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const registration = await loadRegistration(userId);
      setData(registration);
      setLoadError(false);
      if (registration.profile.approval_status === 'approved') {
        const [bids, assignments, board] = await Promise.all([loadMyBids(), loadMyAssignments(), loadJobBoard()]);
        setWork({ bids, assignments, ...board });
      }
    } catch {
      setLoadError(true);
    }
  }, [userId]);

  // Reload whenever the tab comes back into view (e.g. after saving a form).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Staff decisions (approval, documents, vehicle, selection) appear here the moment they are made.
  useLiveRefresh(
    userId
      ? [
          { table: 'driver_profiles', filter: `user_id=eq.${userId}` },
          { table: 'driver_documents', filter: `driver_id=eq.${userId}` },
          { table: 'vehicles', filter: `driver_id=eq.${userId}` },
          { table: 'bids', filter: `driver_id=eq.${userId}` },
          { table: 'assignments', filter: `driver_id=eq.${userId}` },
          { table: 'job_posts' },
        ]
      : null,
    load,
  );

  const status = data?.profile.approval_status ?? 'draft';
  const approved = status === 'approved';
  const editable = canEdit(status);
  const detailsDone = data ? detailsComplete(data.profile) : false;
  const vehicleDone = !!data?.vehicle;
  const documentsDone = data ? documentsComplete(data.documents) : false;
  const doneCount = [detailsDone, vehicleDone, documentsDone].filter(Boolean).length;
  const firstName = me?.full_name?.trim().split(/\s+/)[0];

  const steps = [
    { key: 'details', icon: 'person-outline' as const, done: detailsDone, onPress: () => router.push('/driver-details') },
    { key: 'vehicle', icon: 'car-outline' as const, done: vehicleDone, onPress: () => router.push('/driver-vehicle') },
    { key: 'documents', icon: 'document-text-outline' as const, done: documentsDone, onPress: () => router.push('/driver-documents') },
  ];

  const openBids = work?.bids.filter((b) => b.status === 'submitted').length ?? 0;
  const active = work?.assignments.filter((a) => a.status === 'active') ?? [];
  const completed = work?.assignments.filter((a) => a.status === 'completed').length ?? 0;
  const openJobs = work?.jobs.filter((j) => new Date(j.bid_deadline).getTime() > now) ?? [];
  const newJobs = openJobs.filter((j) => !work?.bidJobIds.has(j.id));

  async function submit() {
    setBusy(true);
    setMessage(null);
    const result = await submitForReview();
    setBusy(false);
    if (!result) {
      setMessage({ tone: 'success', text: t('driver.submitted') });
      await load();
      return;
    }
    const items = (result.items ?? []).map((item) => t(`driver.missing.${item}`)).join(', ');
    setMessage({ tone: 'error', text: t(result.key, { items }) });
  }

  return (
    <Screen
      eyebrow={firstName ? t(greetingKey(), { name: firstName }) : t(`${greetingKey()}Plain`)}
      title={t(approved ? 'mobile.driver.headlineApproved' : 'mobile.driver.headlineSetup')}
      right={<NotificationBell onDark />}
      headerExtra={approved ? <ApprovedBadge label={t('mobile.driver.approvedBadge')} /> : undefined}
      overlap={40}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      {loadError && (
        <Card>
          <FormMessage tone="error">{t('errors.network')}</FormMessage>
          <Button label={t('onboarding.retry')} icon="refresh" onPress={load} />
        </Card>
      )}
      {!data && !loadError && <SkeletonList count={2} />}

      {data && (
        <>
          {!approved && (
          <Enter index={0}>
            <Card>
              <View style={styles.statusRow}>
                <Ring progress={approved ? 1 : doneCount / 3} label={approved ? undefined : `${doneCount}/3`} />
                <View style={styles.flex}>
                  <StatusChip status={status} label={t(`driver.status.${status}`)} />
                  <Text style={[styles.body, { color: theme.ink2, fontFamily: type.body }]}>{t(`driver.statusBody.${status}`)}</Text>
                </View>
              </View>
              {data.profile.review_note && status === 'changes_requested' && (
                <View style={[styles.note, { backgroundColor: theme.dangerSoft }]}>
                  <Text style={[styles.noteLabel, { color: theme.danger, fontFamily: type.bodyBold }]}>{t('driver.reviewNote')}</Text>
                  <Text style={[styles.body, { color: theme.text, fontFamily: type.body }]}>{data.profile.review_note}</Text>
                </View>
              )}
            </Card>
          </Enter>
          )}

          {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}

          {approved ? (
            <>
              {active[0]?.job ? (
                <Enter index={0}>
                  <PressableScale onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: active[0].id } })} accessibilityLabel={t('mobile.driver.currentJob')}>
                    <Card style={{ backgroundColor: theme.primary, borderColor: theme.primary }}>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.currentLabel, { fontFamily: type.bodyMedium }]}>{t('mobile.driver.currentJob')}</Text>
                        {active[0].bookingStatus && <StatusChip label={t(`booking.status.${active[0].bookingStatus}`)} onDark />}
                      </View>
                      <Text style={[styles.currentRoute, { fontFamily: type.heading }]} numberOfLines={1}>
                        {`${active[0].job.pickup_city} → ${active[0].job.delivery_city}`}
                      </Text>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.currentMeta, { fontFamily: type.body }]}>{active[0].job.job_code}</Text>
                        <Ionicons name="arrow-forward-circle" size={26} color="#FFFFFF" />
                      </View>
                    </Card>
                  </PressableScale>
                </Enter>
              ) : (
                <Enter index={0}>
                  <Card>
                    <View style={styles.statusRow}>
                      <View style={[styles.bigIcon, { backgroundColor: theme.primaryFaint }]}>
                        <Ionicons name="briefcase" size={30} color={theme.primary} />
                        {newJobs.length > 0 && (
                          <View style={[styles.bigBadge, { backgroundColor: Palette.sun }]}>
                            <Text style={[styles.bigBadgeText, { fontFamily: type.bodyBold }]}>{newJobs.length > 9 ? '9+' : newJobs.length}</Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.flex}>
                        <Text style={[styles.heroTitle, { color: theme.text, fontFamily: type.heading }]}>
                          {newJobs.length > 0 ? t('mobile.driver.newJobs', { count: newJobs.length }) : t('mobile.driver.noNewJobs')}
                        </Text>
                        <Text style={[styles.body, { color: theme.textSecondary, fontFamily: type.body }]}>{t('mobile.driver.newJobsBody')}</Text>
                      </View>
                    </View>
                    <Button label={t('mobile.driver.seeJobs')} icon="arrow-forward" size="md" onPress={() => router.navigate('/driver/jobs')} />
                  </Card>
                </Enter>
              )}
              <Enter index={1} style={styles.tiles}>
                <IconTile icon="briefcase-outline" label={t('nav.driver.jobs')} badge={newJobs.length} onPress={() => router.navigate('/driver/jobs')} />
                <IconTile icon="pricetag-outline" label={t('nav.driver.bids')} badge={openBids} onPress={() => router.navigate('/driver/bids')} />
                <IconTile icon="navigate-outline" label={t('nav.driver.deliveries')} badge={active.length} onPress={() => router.navigate('/driver/deliveries')} />
                <IconTile icon="document-text-outline" label={t('driver.documents.title')} onPress={() => router.push('/driver-documents')} />
              </Enter>
              <Enter index={2} style={styles.stats}>
                <StatCard icon="pricetag-outline" value={openBids} label={t('mobile.driver.statBids')} tone="waiting" onPress={() => router.navigate('/driver/bids')} />
                <StatCard icon="navigate-outline" value={active.length} label={t('mobile.driver.statActive')} tone="moving" onPress={() => router.navigate('/driver/deliveries')} />
                <StatCard icon="checkmark-done-outline" value={completed} label={t('mobile.driver.statDone')} tone="done" />
              </Enter>
              {openJobs.length > 0 && (
                <>
                  <SectionTitle title={t('mobile.driver.latestJobs')} action={t('mobile.driver.seeAll')} onAction={() => router.navigate('/driver/jobs')} />
                  {openJobs.slice(0, 2).map((job, index) => (
                    <Enter key={job.id} index={3 + index}>
                      <JobCard job={job} bid={!!work?.bidJobIds.has(job.id)} now={now} onPress={() => router.push({ pathname: '/job/[id]', params: { id: job.id } })} />
                    </Enter>
                  ))}
                </>
              )}
            </>
          ) : (
            <Enter index={1}>
              <Card>
                <CardTitle icon="list-outline" title={t('mobile.driver.stepsTitle')} />
                {steps.map((step, index) => (
                  <View key={step.key}>
                    {index > 0 && <Divider />}
                    <PressableScale onPress={step.onPress} haptic={false} accessibilityLabel={t(`driver.steps.${step.key}`)}>
                      <View style={styles.step}>
                        <View style={[styles.stepIcon, { backgroundColor: step.done ? theme.primary : theme.primaryFaint }]}>
                          <Ionicons name={step.done ? 'checkmark' : step.icon} size={18} color={step.done ? theme.onPrimary : theme.primary} />
                        </View>
                        <View style={styles.flex}>
                          <Text style={[styles.stepTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{t(`driver.steps.${step.key}`)}</Text>
                          <Text style={[styles.stepHint, { color: theme.textSecondary, fontFamily: type.body }]}>{t(`driver.steps.${step.key}Hint`)}</Text>
                        </View>
                        <StatusChip tone={step.done ? 'done' : 'idle'} label={step.done ? t('driver.stepDone') : t('driver.stepTodo')} />
                      </View>
                    </PressableScale>
                  </View>
                ))}
              </Card>
              {editable && (
                <View style={styles.submit}>
                  <Button label={t('driver.submit')} icon="send" loading={busy} disabled={!detailsDone || !vehicleDone || !documentsDone} onPress={submit} />
                </View>
              )}
            </Enter>
          )}
        </>
      )}
    </Screen>
  );
}

/** Approval shown as a small badge in the blue header (replaces the big status card once approved). */
function ApprovedBadge({ label }: { label: string }) {
  const type = useTypeface();
  return (
    <View style={styles.badge}>
      <Ionicons name="shield-checkmark" size={15} color="#FFFFFF" />
      <Text style={[styles.badgeText, { fontFamily: type.bodyBold }]}>{label}</Text>
    </View>
  );
}

/** Progress ring (animated) with a check or a label in the middle. */
function Ring({ progress, label }: { progress: number; label?: string }) {
  const theme = useTheme();
  const type = useTypeface();
  const size = 76;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const value = useSharedValue(0);
  useEffect(() => {
    value.value = withTiming(progress, { duration: 900 });
  }, [progress, value]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - value.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.primarySoft} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={progress >= 1 ? Palette.brand600 : Palette.sun}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={props}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {label ? (
        <Text style={[styles.ringLabel, { color: theme.text, fontFamily: type.heading }]}>{label}</Text>
      ) : (
        <Ionicons name="shield-checkmark" size={28} color={theme.primary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 6 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  body: { fontSize: 14, lineHeight: 20 },
  note: { borderRadius: 12, padding: 12, gap: 4 },
  noteLabel: { fontSize: 13 },
  tiles: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  stats: { flexDirection: 'row', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  currentLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 13 },
  currentRoute: { color: '#FFFFFF', fontSize: 20, letterSpacing: -0.3 },
  currentMeta: { color: 'rgba(255,255,255,0.85)', fontSize: 13, letterSpacing: 0.5 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, minHeight: 60 },
  stepIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  stepTitle: { fontSize: 15 },
  stepHint: { fontSize: 12.5, lineHeight: 17 },
  ringLabel: { fontSize: 17 },
  submit: { marginTop: 14 },
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.18)' },
  badgeText: { color: '#FFFFFF', fontSize: 13 },
  bigIcon: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  bigBadge: { position: 'absolute', top: -6, right: -6, minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  bigBadgeText: { color: '#451A03', fontSize: 12 },
  heroTitle: { fontSize: 18, lineHeight: 24 },
});
