import { authErrorKey, fieldErrors, resetRequestSchema } from '@freight/shared';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AuthLayout, AuthSwitch } from '@/components/auth-layout';
import { Button } from '@/components/button';
import { FormMessage } from '@/components/form-message';
import { TextField } from '@/components/text-field';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const { configured } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setFormError(null);
    const parsed = resetRequestSchema.safeParse({ email });
    if (!parsed.success) {
      setError(fieldErrors(parsed.error).email);
      return;
    }
    setError(undefined);
    if (!configured) {
      setFormError('errors.notConfigured');
      return;
    }
    setBusy(true);
    const { error: resetError } = await getSupabase().auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: Linking.createURL('/reset-password'),
    });
    setBusy(false);
    // Only network and rate-limit problems are shown. Otherwise the same message appears whether
    // or not the address has an account, so this screen cannot be used to look people up.
    const key = resetError ? authErrorKey(resetError) : null;
    if (key === 'errors.network' || key === 'errors.tooManyAttempts') setFormError(key);
    else setSentTo(parsed.data.email);
  }

  return (
    <AuthLayout
      title={t('auth.resetTitle')}
      subtitle={t('auth.resetSubtitle')}
      footer={<AuthSwitch question="" action={t('auth.backToSignIn')} onPress={() => router.replace('/sign-in')} />}
    >
      {formError && <FormMessage tone="error">{t(formError)}</FormMessage>}
      {sentTo && <FormMessage tone="success">{t('auth.resetSent', { email: sentTo })}</FormMessage>}
      <TextField
        label={t('auth.email')}
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        error={error}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        returnKeyType="send"
        onSubmitEditing={submit}
      />
      <Button label={t('auth.sendResetLink')} icon="send" loading={busy} onPress={submit} />
    </AuthLayout>
  );
}
