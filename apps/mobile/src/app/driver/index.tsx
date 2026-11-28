import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { FormMessage } from '@/components/form-message';
import { NotificationBell } from '@/components/notification-bell';
import { Brand } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { canEdit, detailsComplete, documentsComplete, loadRegistration, submitForReview, type Registration } from '@/lib/driver-api';
import { useLiveRefresh } from '@/lib/realtime';

/** Driver "Status" tab: approval status and the registration checklist. */
export default function DriverStatusScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session } = useAuth();
  const userId = session?.user.id;

  const [data, setData] = useState<Registration | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      setData(await loadRegistration(userId));
      setLoadError(false);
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

  // Staff decisions (approval, documents, vehicle) appear here the moment they are made.
  useLiveRefresh(
    userId
      ? [
          { table: 'driver_profiles', filter: `user_id=eq.${userId}` },
          { table: 'driver_documents', filter: `driver_id=eq.${userId}` },
          { table: 'vehicles', filter: `driver_id=eq.${userId}` },
        ]
      : null,
    load,
  );

  if (!data) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: theme.background }]}>
        {loadError ? (
          <View style={styles.padded}>
            <FormMessage tone="error">{t('errors.network')}</FormMessage>
            <Button label={t('onboarding.retry')} icon="refresh" onPress={load} />
          </View>
        ) : (
          <ActivityIndicator color={theme.accent} />
        )}
      </SafeAreaView>
    );
  }

  const { profile, vehicle } = data;
  const status = profile.approval_status;
  const editable = canEdit(status);
  const detailsDone = detailsComplete(profile);
  const vehicleDone = !!vehicle;
  const documentsDone = documentsComplete(data.documents);

  const steps = [
    { key: 'details', icon: 'person' as const, done: detailsDone, onPress: () => router.push('/driver-details') },
    { key: 'vehicle', icon: 'car' as const, done: vehicleDone, onPress: () => router.push('/driver-vehicle') },
    { key: 'documents', icon: 'document-text' as const, done: documentsDone, onPress: () => router.push('/driver-documents') },
  ];

  const statusTone = status === 'approved' ? Brand.coral : status === 'rejected' || status === 'suspended' ? theme.accentText : theme.text;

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
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
        <ScrollView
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
        >
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: theme.text, fontFamily: type.display }]}>{t('nav.driver.status')}</Text>
            <NotificationBell />
          </View>

          <View style={[styles.statusCard, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.statusRow}>
              <View style={[styles.dot, { backgroundColor: statusTone }]} />
              <Text style={[styles.statusTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{t(`driver.status.${status}`)}</Text>
            </View>
            <Text style={[styles.body, { color: theme.textSecondary, fontFamily: type.body }]}>{t(`driver.statusBody.${status}`)}</Text>
            {profile.review_note && status === 'changes_requested' && (
              <View style={[styles.note, { borderColor: theme.backgroundSelected }]}>
                <Text style={[styles.noteLabel, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{t('driver.reviewNote')}</Text>
                <Text style={[styles.body, { color: theme.text, fontFamily: type.body }]}>{profile.review_note}</Text>
              </View>
            )}
          </View>

          {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}

          <View style={[styles.list, { backgroundColor: theme.backgroundElement }]}>
            {steps.map((step, index) => {
              const disabled = !step.onPress;
              return (
                <Pressable
                  key={step.key}
                  accessibilityRole="button"
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={step.onPress}
                  style={[styles.step, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.backgroundSelected }]}
                >
                  <View style={[styles.stepIcon, { backgroundColor: step.done ? Brand.coral : theme.backgroundSelected }]}>
                    <Ionicons name={step.done ? 'checkmark' : step.icon} size={18} color={step.done ? Brand.navy : theme.text} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={[styles.stepTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{t(`driver.steps.${step.key}`)}</Text>
                    <Text style={[styles.stepHint, { color: theme.textSecondary, fontFamily: type.body }]}>{t(`driver.steps.${step.key}Hint`)}</Text>
                  </View>
                  <Text style={[styles.badge, { color: step.done ? theme.accentText : theme.textSecondary, fontFamily: type.bodyMedium }]}>
                    {step.done ? t('driver.stepDone') : t('driver.stepTodo')}
                  </Text>
                  {!disabled && <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />}
                </Pressable>
              );
            })}
          </View>

          {editable && (
            <Button label={t('driver.submit')} icon="send" loading={busy} disabled={!detailsDone || !vehicleDone || !documentsDone} onPress={submit} />
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  padded: { padding: 20, gap: 16, alignSelf: 'stretch' },
  content: { padding: 20, gap: 18, paddingBottom: 40 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 40, lineHeight: 46, letterSpacing: -1 },
  statusCard: { borderRadius: 24, padding: 18, gap: 10 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  statusTitle: { fontSize: 18 },
  body: { fontSize: 15, lineHeight: 22 },
  note: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 4 },
  noteLabel: { fontSize: 13 },
  list: { borderRadius: 24, paddingHorizontal: 16 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, minHeight: 64 },
  stepIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  stepTitle: { fontSize: 16 },
  stepHint: { fontSize: 13, lineHeight: 18 },
  badge: { fontSize: 13 },
});
