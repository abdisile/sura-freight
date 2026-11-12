import { authErrorKey, fieldErrors, signInWithEmailSchema, signInWithPhoneSchema } from '@freight/shared';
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
import { signInWithPhone } from '@/lib/phone-sign-in';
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
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setFormError(null);
    const parsed =
      method === 'email' ? signInWithEmailSchema.safeParse({ email, password }) : signInWithPhoneSchema.safeParse({ phone, password });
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
    // On success the auth listener switches to the customer or driver area automatically.
    if ('email' in parsed.data) {
      const { error } = await getSupabase().auth.signInWithPassword(parsed.data);
      setFormError(error ? authErrorKey(error) : null);
    } else {
      setFormError(await signInWithPhone(parsed.data.phone, parsed.data.password));
    }
    setBusy(false);
  }

  return (
    <AuthLayout
      title={t('auth.signInTitle')}
      subtitle={t('auth.signInSubtitle')}
      footer={<AuthSwitch question={t('auth.noAccount')} action={t('auth.createAccount')} onPress={() => router.replace('/sign-up')} />}
    >
      {/* Email or phone number, each with the password (D-05). */}
      <View accessibilityRole="tablist" style={[styles.segment, { backgroundColor: theme.backgroundElement }]}>
        {(['email', 'phone'] as const).map((option) => {
          const selected = method === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                setMethod(option);
                setErrors({});
                setFormError(null);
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

      {formError && <FormMessage tone="error">{t(formError)}</FormMessage>}
      {method === 'email' ? (
        <TextField
          key="email"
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
      ) : (
        <TextField
          key="phone"
          label={t('auth.phone')}
          icon="call-outline"
          hint={t('auth.phoneHint')}
          value={phone}
          onChangeText={setPhone}
          error={errors.phone}
          autoComplete="tel"
          textContentType="telephoneNumber"
          keyboardType="phone-pad"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
      )}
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
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', borderRadius: 999, padding: 4 },
  segmentItem: { flex: 1, minHeight: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  forgot: { alignSelf: 'flex-end', marginTop: -4 },
});
