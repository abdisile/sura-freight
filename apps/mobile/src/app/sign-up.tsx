import { authErrorKey, fieldErrors, isLanguage, signUpSchema } from '@freight/shared';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View, type TextInputInstance } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { AuthLayout, AuthSwitch } from '@/components/auth-layout';
import { Button } from '@/components/button';
import { FormMessage } from '@/components/form-message';
import { RolePicker, type SignUpRole } from '@/components/role-picker';
import { TextField } from '@/components/text-field';
import { Palette } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';

const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '');

export default function SignUpScreen() {
  const { t, i18n } = useTranslation();
  const { configured } = useAuth();
  const emailRef = useRef<TextInputInstance>(null);
  const phoneRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  const [role, setRole] = useState<SignUpRole | undefined>();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit() {
    setFormError(null);
    const parsed = signUpSchema.safeParse({
      role,
      fullName,
      email,
      phone,
      password,
      confirmPassword,
      language: isLanguage(i18n.language) ? i18n.language : 'en',
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    if (!configured) {
      setFormError('errors.notConfigured');
      return;
    }

    const data = parsed.data;
    setBusy(true);
    const { data: result, error } = await getSupabase().auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        // Read by the database sign-up trigger, which only accepts customer or driver.
        data: { role: data.role, full_name: data.fullName, phone: data.phone, preferred_language: data.language },
        // The confirmation link opens a page on the website saying "confirmed, sign in in the app".
        // (A phone link back into the app would need the app installed on the device reading email.)
        emailRedirectTo: SITE_URL ? `${SITE_URL}/${data.language}/auth/confirmed` : Linking.createURL('/'),
      },
    });
    setBusy(false);

    if (error) {
      setFormError(authErrorKey(error));
      return;
    }
    // With email confirmation on, there is no session yet: ask the person to check their inbox.
    // (Supabase gives the same answer for an address that is already registered, so this
    // never reveals who has an account.) With it off, the auth listener signs them straight in.
    if (!result.session) setSentTo(data.email);
  }

  if (sentTo) return <CheckEmail email={sentTo} />;

  return (
    <AuthLayout
      title={t('auth.signUpTitle')}
      subtitle={t('auth.signUpSubtitle')}
      footer={<AuthSwitch question={t('auth.haveAccount')} action={t('auth.signIn')} onPress={() => router.replace('/sign-in')} />}
    >
      {formError && <FormMessage tone="error">{t(formError)}</FormMessage>}
      <RolePicker value={role} onChange={setRole} error={errors.role} />
      <TextField
        label={t('auth.fullName')}
        icon="person-outline"
        value={fullName}
        onChangeText={setFullName}
        error={errors.fullName}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <TextField
        ref={emailRef}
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
        onSubmitEditing={() => phoneRef.current?.focus()}
      />
      <TextField
        ref={phoneRef}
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
      <TextField
        ref={passwordRef}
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
      <Button label={t('auth.createAccount')} icon="arrow-forward" loading={busy} onPress={submit} />
    </AuthLayout>
  );
}

function CheckEmail({ email }: { email: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  return (
    <AuthLayout title={t('auth.checkEmailTitle')}>
      <View style={styles.center}>
        <View style={styles.iconCircle}>
          <Ionicons name="mail-open" size={40} color="#FFFFFF" />
        </View>
        <Text style={[styles.body, { color: theme.textSecondary, fontFamily: type.body }]}>{t('auth.checkEmailBody', { email })}</Text>
      </View>
      <Button label={t('auth.backToSignIn')} variant="outline" onPress={() => router.replace('/sign-in')} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: 20, paddingVertical: 12 },
  iconCircle: { width: 96, height: 96, borderRadius: 32, backgroundColor: Palette.brand600, alignItems: 'center', justifyContent: 'center' },
  body: { fontSize: 16, lineHeight: 24, textAlign: 'center' },
});
