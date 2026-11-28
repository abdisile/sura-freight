import { formatEthiopianPhone } from '@freight/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/curved-header';
import { FormMessage } from '@/components/form-message';
import { TextField } from '@/components/text-field';
import { Card, Enter } from '@/components/ui';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';

/**
 * Edit own profile: full name, and business name for customers. Only these columns can be written by
 * the person (column grants on profiles); the phone number is shown but changing it needs verification
 * first (D-05a), so it is read-only here.
 */
export default function EditProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session, profile, reloadProfile } = useAuth();
  const userId = session?.user.id;
  const customer = profile?.role === 'customer';
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [businessName, setBusinessName] = useState('');
  const [errors, setErrors] = useState<{ fullName?: string; businessName?: string }>({});
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; key: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId || !customer) return;
    getSupabase()
      .from('profiles')
      .select('business_name')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => setBusinessName((data?.business_name as string | null) ?? ''));
  }, [userId, customer]);

  const save = async () => {
    const name = fullName.trim();
    const business = businessName.trim();
    const next: typeof errors = {};
    if (name.length < 2) next.fullName = 'errors.nameTooShort';
    else if (name.length > 200) next.fullName = 'errors.nameTooLong';
    if (business.length > 200) next.businessName = 'errors.tooLong';
    setErrors(next);
    if (Object.keys(next).length || !userId) return;
    setBusy(true);
    setMessage(null);
    const values: Record<string, string | null> = { full_name: name };
    if (customer) values.business_name = business || null;
    const { error } = await getSupabase().from('profiles').update(values).eq('id', userId);
    setBusy(false);
    if (error) {
      setMessage({ tone: 'error', key: 'errors.network' });
      return;
    }
    await reloadProfile();
    setMessage({ tone: 'success', key: 'mobile.account.saved' });
    setTimeout(() => (router.canGoBack() ? router.back() : null), 700);
  };

  return (
    <Screen back title={t('mobile.account.edit')} subtitle={t('mobile.account.editSubtitle')}>
      <Enter index={0}>
        <Card style={styles.form}>
          {message && <FormMessage tone={message.tone}>{t(message.key)}</FormMessage>}
          <TextField
            label={t('auth.fullName')}
            value={fullName}
            onChangeText={(v) => {
              setFullName(v);
              setErrors((e) => ({ ...e, fullName: undefined }));
            }}
            autoComplete="name"
            textContentType="name"
            error={errors.fullName}
            icon="person-outline"
          />
          {customer && (
            <TextField
              label={t('mobile.account.businessName')}
              hint={t('mobile.account.businessNameHint')}
              value={businessName}
              onChangeText={(v) => {
                setBusinessName(v);
                setErrors((e) => ({ ...e, businessName: undefined }));
              }}
              error={errors.businessName}
              icon="business-outline"
            />
          )}
          <View style={[styles.readOnly, { backgroundColor: theme.primaryFaint }]}>
            <Text style={[styles.label, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{t('account.phone')}</Text>
            <Text style={[styles.value, { color: theme.text, fontFamily: type.bodyBold }]}>{profile?.phone ? formatEthiopianPhone(profile.phone) : '—'}</Text>
            <Text style={[styles.label, { color: theme.textSecondary, fontFamily: type.body }]}>{t('mobile.account.phoneLocked')}</Text>
          </View>
          <Button label={t('driver.details.save')} icon="checkmark" iconPosition="left" loading={busy} onPress={save} />
        </Card>
      </Enter>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16, padding: 18 },
  readOnly: { borderRadius: 12, padding: 12, gap: 4 },
  label: { fontSize: 12.5, lineHeight: 17 },
  value: { fontSize: 16 },
});
