import { authErrorKey, fieldErrors, newPasswordSchema } from '@freight/shared';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View, type TextInputInstance } from 'react-native';

import { AuthLayout } from '@/components/auth-layout';
import { Button } from '@/components/button';
import { FormMessage } from '@/components/form-message';
import { TextField } from '@/components/text-field';
import { useTheme } from '@/hooks/use-theme';
import { getSupabase, supabaseConfigured } from '@/lib/supabase';

/** Reads `#access_token=...&refresh_token=...` (or `#error_code=...`) from an email link. */
function tokensFrom(url: string | null) {
  if (!url) return null;
  const hash = url.split('#')[1] ?? url.split('?')[1] ?? '';
  const params = new URLSearchParams(hash);
  if (params.get('error_code') || params.get('error')) return { error: true as const };
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  return access_token && refresh_token ? { access_token, refresh_token } : null;
}

/**
 * Opened from the password-reset email (Supabase redirects to `<app>/reset-password#...`).
 * Signs in with the one-time recovery session, then lets the person choose a new password.
 */
export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const url = Linking.useURL();
  const confirmRef = useRef<TextInputInstance>(null);

  const [session, setSessionState] = useState<'pending' | 'ok' | 'failed'>('pending');
  const [waitedTooLong, setWaitedTooLong] = useState(false);
  const [done, setDone] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tokens = useMemo(() => tokensFrom(url), [url]);

  useEffect(() => {
    if (!supabaseConfigured) return;
    if (!tokens) {
      // The link may still be arriving; give it a moment before calling it invalid.
      const timer = setTimeout(() => setWaitedTooLong(true), 2500);
      return () => clearTimeout(timer);
    }
    if ('error' in tokens) return;
    getSupabase()
      .auth.setSession(tokens)
      .then(({ error }) => setSessionState(error ? 'failed' : 'ok'));
  }, [tokens]);

  const state: 'checking' | 'ready' | 'invalid' | 'done' = done
    ? 'done'
    : !supabaseConfigured || (tokens && 'error' in tokens) || session === 'failed' || (!tokens && waitedTooLong)
      ? 'invalid'
      : session === 'ok'
        ? 'ready'
        : 'checking';

  async function submit() {
    setFormError(null);
    const parsed = newPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setBusy(true);
    const { error } = await getSupabase().auth.updateUser({ password: parsed.data.password });
    setBusy(false);
    if (error) setFormError(authErrorKey(error));
    else setDone(true);
  }

  if (state === 'checking') {
    return (
      <AuthLayout title={t('auth.newPasswordTitle')}>
        <View style={{ paddingVertical: 32 }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </AuthLayout>
    );
  }

  if (state === 'invalid') {
    return (
      <AuthLayout title={t('auth.newPasswordTitle')}>
        <FormMessage tone="error">{t('auth.resetLinkInvalid')}</FormMessage>
        <Button label={t('auth.sendResetLink')} onPress={() => router.replace('/forgot-password')} />
      </AuthLayout>
    );
  }

  if (state === 'done') {
    return (
      <AuthLayout title={t('auth.newPasswordTitle')} showBack={false}>
        <FormMessage tone="success">{t('auth.passwordUpdated')}</FormMessage>
        {/* Already signed in with the new password: continue into the app. */}
        <Button label={t('onboarding.getStarted')} icon="arrow-forward" onPress={() => router.replace('/')} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t('auth.newPasswordTitle')} showBack={false}>
      {formError && <FormMessage tone="error">{t(formError)}</FormMessage>}
      <TextField
        label={t('auth.password')}
        icon="lock-closed-outline"
        hint={t('auth.passwordHint')}
        secure
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <TextField
        ref={confirmRef}
        label={t('auth.confirmPassword')}
        icon="lock-closed-outline"
        secure
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        error={errors.confirmPassword}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button label={t('auth.saveNewPassword')} icon="checkmark" loading={busy} onPress={submit} />
    </AuthLayout>
  );
}
