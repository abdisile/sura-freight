import { formatEthiopianPhone } from '@freight/shared';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';

import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Screen } from '@/components/curved-header';
import { Card, CardTitle, Divider, Enter, MenuRow, StatusChip } from '@/components/ui';
import { Palette } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';

import { LanguageSwitcher } from './language-switcher';

/** Account tab for customers and drivers: profile, edit, settings, shortcuts, sign out. */
export function AccountScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session, profile, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const driver = profile?.role === 'driver';

  const name = profile?.full_name ?? '';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <Screen
      overlap={30}
      headerExtra={
        <View style={styles.profile}>
          <Animated.View entering={ZoomIn.duration(420).reduceMotion(ReduceMotion.System)} style={styles.avatar}>
            <Text style={[styles.initials, { fontFamily: type.heading }]}>{initials || '?'}</Text>
          </Animated.View>
          <Text style={[styles.name, { fontFamily: type.heading }]} numberOfLines={1}>
            {name || t('account.title')}
          </Text>
          {profile && (
            <View style={styles.center}>
              <StatusChip label={t(`role.${profile.role}`)} onDark />
            </View>
          )}
        </View>
      }
    >
      <Enter index={0}>
        <Card>
          <CardTitle icon="person-outline" title={t('mobile.account.details')} />
          <MenuRow icon="mail-outline" title={t('account.email')} subtitle={session?.user.email ?? ''} />
          <Divider />
          <MenuRow icon="call-outline" title={t('account.phone')} subtitle={profile?.phone ? formatEthiopianPhone(profile.phone) : t('mobile.account.noPhone')} />
          <Button label={t('mobile.account.edit')} icon="create-outline" iconPosition="left" variant="secondary" size="md" onPress={() => router.push('/edit-profile')} />
        </Card>
      </Enter>

      {driver && (
        <Enter index={1}>
          <Card>
            <CardTitle icon="car-outline" title={t('mobile.account.registration')} />
            <MenuRow icon="id-card-outline" title={t('driver.details.title')} onPress={() => router.push('/driver-details')} />
            <Divider />
            <MenuRow icon="bus-outline" title={t('driver.vehicle.title')} onPress={() => router.push('/driver-vehicle')} />
            <Divider />
            <MenuRow icon="document-text-outline" title={t('driver.documents.title')} onPress={() => router.push('/driver-documents')} />
          </Card>
        </Enter>
      )}

      <Enter index={2}>
        <Card>
          <CardTitle icon="settings-outline" title={t('mobile.account.settings')} />
          <MenuRow icon="globe-outline" title={t('account.language')} right={<LanguageSwitcher />} />
          <Divider />
          <MenuRow icon="notifications-outline" title={t('notifications.title')} onPress={() => router.push('/notifications')} />
          {driver && (
            <>
              <Divider />
              <MenuRow icon="headset-outline" title={t('nav.customer.support')} onPress={() => router.push('/help')} />
            </>
          )}
        </Card>
      </Enter>

      <Enter index={3}>
        <Card>
          <MenuRow icon="log-out-outline" title={t('auth.signOut')} danger onPress={() => setConfirming(true)} />
        </Card>
      </Enter>

      <ConfirmDialog
        visible={confirming}
        icon="log-out-outline"
        title={t('mobile.signOut.title')}
        body={t('mobile.signOut.body')}
        confirmLabel={t('auth.signOut')}
        cancelLabel={t('mobile.signOut.cancel')}
        destructive
        busy={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={async () => {
          if (busy) return;
          setBusy(true);
          await signOut();
        }}
      />

      <Text style={[styles.version, { color: theme.textSecondary, fontFamily: type.body }]}>
        {`${t('app.name')} ${Constants.expoConfig?.version ?? ''} · ${t('welcome.devNotice')}`}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { alignItems: 'center', gap: 10, marginTop: -6 },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  initials: { color: Palette.brand700, fontSize: 28 },
  name: { color: '#FFFFFF', fontSize: 22, letterSpacing: -0.3, maxWidth: '90%' },
  version: { fontSize: 12, textAlign: 'center', marginTop: 4 },
  center: { alignSelf: 'center' },
});
