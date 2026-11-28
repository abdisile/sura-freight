import '@/lib/i18n';
// Registers the background location task before anything else runs (driver journeys).
import '@/lib/tracking';

// Per-weight imports so only the weights we use are bundled. All fonts ship inside the app.
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';
import { Poppins_800ExtraBold } from '@expo-google-fonts/poppins/800ExtraBold';
import { NotoSansEthiopic_400Regular } from '@expo-google-fonts/noto-sans-ethiopic/400Regular';
import { NotoSansEthiopic_600SemiBold } from '@expo-google-fonts/noto-sans-ethiopic/600SemiBold';
import { NotoSansEthiopic_800ExtraBold } from '@expo-google-fonts/noto-sans-ethiopic/800ExtraBold';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { AnimatedSplash } from '@/components/animated-splash';
import { AuthLayout } from '@/components/auth-layout';
import { Button } from '@/components/button';
import { FormMessage } from '@/components/form-message';
import { OfflineBanner } from '@/components/offline-banner';
import { Colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { onReconnect } from '@/lib/online';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // Light only (your request, 2026-11-28): white like the reference, whatever the phone's setting.
  const scheme = 'light' as 'light' | 'dark';
  const [fontsLoaded, fontError] = useFonts({
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_800ExtraBold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    NotoSansEthiopic_400Regular,
    NotoSansEthiopic_600SemiBold,
    NotoSansEthiopic_800ExtraBold,
  });

  const ready = fontsLoaded || !!fontError;

  // The animated splash (same navy background) takes over from the native one seamlessly.
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  const colors = Colors[scheme];
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, background: colors.background, card: colors.background, text: colors.text } };

  return (
    <ThemeProvider value={theme}>
      <AuthProvider>
        <StatusBar style="light" />
        <RootNavigator background={colors.background} />
      </AuthProvider>
    </ThemeProvider>
  );
}

/**
 * Screens available depend on who is signed in (expo-router route guards). This is for
 * usability only: the database enforces every rule again (RLS), whatever the app shows.
 */
function RootNavigator({ background }: { background: string }) {
  const { status, profile, profileError } = useAuth();
  // For navigation, someone counts as signed in only once their role is known. Otherwise, in the
  // moment between sign-in and the profile arriving, no area would be open and the router would
  // jump to the only unguarded screen (reset-password) and stay there.
  const signedIn = status === 'signedIn' && !!profile;
  const role = profile?.role;
  // Keep the splash up until we know which area to open.
  const ready = status !== 'loading' && (status !== 'signedIn' || !!profile || profileError);
  // Once signed in, the welcome and sign-in screens (still lower in the history) send people to
  // their own home, not to whichever screen the router would fall back to.
  // Everyone starts on their own Home tab.
  const home = role === 'driver' ? '/driver' : role === 'admin' ? '/admin-on-web' : '/customer';
  // Mount the navigator only once the first session check is done. Before that every signed-in screen
  // counts as locked, so a link opened from outside (a booking link, a notification tap) would be
  // redirected away and lost. After the first check it stays mounted (sign-in and sign-out included).
  const [started, setStarted] = useState(false);
  if (ready && !started) setStarted(true);

  return (
    <>
      {!started && !ready ? null : status === 'signedIn' && !profile && profileError ? (
        <AccountProblem />
      ) : (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: background },
            // Native transitions: iOS push by default, a matching slide on Android.
            animation: Platform.OS === 'android' ? 'slide_from_right' : 'default',
          }}
        >
          <Stack.Protected guard={!signedIn} redirectTo={home}>
            <Stack.Screen name="index" options={{ animation: 'fade' }} />
            <Stack.Screen name="sign-in" />
            <Stack.Screen name="sign-up" />
            <Stack.Screen name="forgot-password" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && role === 'customer'}>
            <Stack.Screen name="customer" options={{ animation: 'fade' }} />
            <Stack.Screen name="booking/[id]" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && role === 'driver'}>
            <Stack.Screen name="driver" options={{ animation: 'fade' }} />
            <Stack.Screen name="driver-details" />
            <Stack.Screen name="driver-vehicle" />
            <Stack.Screen name="driver-documents" />
            <Stack.Screen name="job/[id]" />
            <Stack.Screen name="assignment/[id]" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && (role === 'customer' || role === 'driver')}>
            <Stack.Screen name="notifications" />
            <Stack.Screen name="help" />
            <Stack.Screen name="edit-profile" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && role === 'admin'}>
            <Stack.Screen name="admin-on-web" options={{ animation: 'fade' }} />
          </Stack.Protected>
          {/* Opened from the password-reset email, signed in or not. */}
          <Stack.Screen name="reset-password" />
        </Stack>
      )}
      <OfflineBanner />
      <AnimatedSplash ready={ready} />
    </>
  );
}

/** Signed in, but the account details could not be loaded (usually no connection). */
function AccountProblem() {
  const { t } = useTranslation();
  const { reloadProfile, signOut } = useAuth();
  // Try again by itself as soon as the connection is back (M7.6).
  useEffect(() => onReconnect(() => void reloadProfile()), [reloadProfile]);
  return (
    <AuthLayout title={t('onboarding.accountLoadFailed')} showBack={false}>
      <FormMessage tone="error">{t('errors.network')}</FormMessage>
      <Button label={t('onboarding.retry')} icon="refresh" onPress={reloadProfile} />
      <Button label={t('auth.signOut')} variant="ghost" size="md" onPress={signOut} />
    </AuthLayout>
  );
}
