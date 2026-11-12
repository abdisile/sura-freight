import { authErrorKey, fieldErrors, signInWithEmailSchema } from '@freight/shared';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, type TextInputInstance } from 'react-native';

import { AuthLayout, AuthSwitch } from '@/components/auth-layout';
import { Button } from '@/components/button';
import { FormMessage } from '@/components/form-message';
import { TextField } from '@/components/text-field';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { selectionFeedback } from '@/lib/haptics';
import { getSupabase } from '@/lib/supabase';

type Method = 'email' | 'phone';

export default function SignInScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { configured } = useAuth();
  const passwordRef = useRef<TextInputInstance>(null);

  const [method, setMethod] = useState<Method>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setFormError(null);
    const parsed = signInWithEmailSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    if (!configured) {
      setFormError('errors.notConfigured');
      return;
    }
    setBusy(true);
    const { error } = await getSupabase().auth.signInWithPassword(parsed.data);
    setBusy(false);
    // On success the auth listener switches to the customer or driver area automatically.
    if (error) setFormError(authErrorKey(error));
  }

  return (
    <AuthLayout
      title={t('auth.signInTitle')}
      subtitle={t('auth.signInSubtitle')}
      footer={<AuthSwitch question={t('auth.noAccount')} action={t('auth.createAccount')} onPress={() => router.replace('/sign-up')} />}
    >
      {/* Email or phone (phone + password sign-in arrives with task 3.1a, D-05). */}
      <View accessibilityRole="tablist" style={[styles.segment, { backgroundColor: theme.backgroundElement }]}>
        {(['email', 'phone'] as const).map((option) => {
          const selected = method === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                if (!selected) selectionFeedback();
                setMethod(option);
              }}
              style={[styles.segmentItem, selected && { backgroundColor: theme.text }]}
            >
              <Text style={{ color: selected ? theme.background : theme.textSecondary, fontFamily: type.bodyBold, fontSize: 14 }}>
                {t(option === 'email' ? 'auth.withEmail' : 'auth.withPhone')}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {method === 'phone' ? (
        <FormMessage tone="info">{t('auth.phoneSignInSoon')}</FormMessage>
      ) : (
        <>
          {formError && <FormMessage tone="error">{t(formError)}</FormMessage>}
          <TextField
            label={t('auth.email')}
            icon="mail-outline"
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            keyboardType="email-address"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <TextField
            ref={passwordRef}
            label={t('auth.password')}
            icon="lock-closed-outline"
            secure
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/forgot-password')} style={styles.forgot}>
            <Text style={{ color: theme.accentText, fontFamily: type.bodyBold, fontSize: 14 }}>{t('auth.forgotPassword')}</Text>
          </Pressable>
          <Button label={t('auth.signIn')} icon="arrow-forward" loading={busy} onPress={submit} />
        </>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', borderRadius: 999, padding: 4 },
  segmentItem: { flex: 1, minHeight: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  forgot: { alignSelf: 'flex-end', marginTop: -4 },
});
