import { driverDetailsSchema, fieldErrors } from '@freight/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/curved-header';
import { SkeletonList } from '@/components/ui';
import { Button } from '@/components/button';
import { SelectField } from '@/components/select-field';
import { DateField } from '@/components/date-field';
import { FormMessage } from '@/components/form-message';
import { TextField } from '@/components/text-field';
import { cardShadow } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { loadRegistration, saveDetails } from '@/lib/driver-api';
import { lockReason } from '@/lib/driver-lock';

/** Driver details: licence, experience, regions and emergency contact (brief page 3). */
export default function DriverDetailsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session } = useAuth();
  const userId = session?.user.id ?? '';

  const [loaded, setLoaded] = useState(false);
  const [lockKey, setLockKey] = useState<string | null>(null);
  const locked = !!lockKey;
  const [regionOptions, setRegionOptions] = useState<string[]>([]);
  const [form, setForm] = useState({
    licenceNumber: '',
    licenceExpiry: '',
    experienceYears: '',
    freightExperience: '',
    regions: [] as string[],
    routes: '',
    emergencyName: '',
    emergencyRelationship: '',
    emergencyPhone: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadRegistration(userId)
      .then(({ profile, regions }) => {
        setRegionOptions(regions);
        setLockKey(lockReason(profile.approval_status));
        setForm({
          licenceNumber: profile.licence_number ?? '',
          licenceExpiry: profile.licence_expiry ?? '',
          experienceYears: profile.driving_experience_years?.toString() ?? '',
          freightExperience: profile.freight_experience ?? '',
          regions: profile.familiar_regions,
          routes: profile.familiar_routes ?? '',
          emergencyName: profile.emergency_contact_name ?? '',
          emergencyRelationship: profile.emergency_contact_relationship ?? '',
          emergencyPhone: profile.emergency_contact_phone ?? '',
        });
        setLoaded(true);
      })
      .catch(() => setFormError('errors.network'));
  }, [userId]);

  const set = (key: keyof typeof form) => (value: string | string[]) => {
    setForm((f) => ({ ...f, [key]: value }));
    // An edited field's old error disappears straight away.
    setErrors((e) => {
      if (!(key in e)) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
  };

  async function save() {
    setFormError(null);
    const parsed = driverDetailsSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    const v = parsed.data;
    setBusy(true);
    const error = await saveDetails(userId, {
      licence_number: v.licenceNumber,
      licence_expiry: v.licenceExpiry,
      driving_experience_years: v.experienceYears,
      freight_experience: v.freightExperience,
      familiar_regions: v.regions,
      familiar_routes: v.routes,
      emergency_contact_name: v.emergencyName,
      emergency_contact_relationship: v.emergencyRelationship,
      emergency_contact_phone: v.emergencyPhone,
    });
    setBusy(false);
    if (error) setFormError(error);
    else router.back();
  }

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  return (
    <Screen back title={t('driver.details.title')}>
      {!loaded && !formError && <SkeletonList count={2} />}
      {formError && <FormMessage tone="error">{t(formError)}</FormMessage>}
      {lockKey && <FormMessage tone="info">{t(lockKey)}</FormMessage>}
      {loaded && (
        <View pointerEvents={locked ? 'none' : 'auto'} style={[styles.form, styles.formCard, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme), locked && styles.locked]}>
          <TextField
            label={t('driver.details.licenceNumber')}
            icon="card-outline"
            value={form.licenceNumber}
            onChangeText={set('licenceNumber')}
            error={errors.licenceNumber}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          <DateField
            label={t('driver.details.licenceExpiry')}
            value={form.licenceExpiry || null}
            onChange={set('licenceExpiry')}
            minimumDate={tomorrow}
            error={errors.licenceExpiry}
          />
          <TextField
            label={t('driver.details.experienceYears')}
            icon="time-outline"
            value={form.experienceYears}
            onChangeText={set('experienceYears')}
            error={errors.experienceYears}
            keyboardType="number-pad"
          />
          <TextField
            label={t('driver.details.freightExperience')}
            hint={t('driver.details.freightExperienceHint')}
            value={form.freightExperience}
            onChangeText={set('freightExperience')}
            error={errors.freightExperience}
            multiline
          />
          <SelectField
            label={t('driver.details.regions')}
            placeholder={t('mobile.select.regionsPlaceholder')}
            leadingIcon="map-outline"
            multiple
            options={regionOptions.map((code) => ({ value: code, label: t(`region.${code}`) }))}
            value={form.regions}
            onChange={set('regions')}
            error={errors.regions}
            errorText={errors.regions ? t(errors.regions) : undefined}
          />
          <TextField label={t('driver.details.routes')} value={form.routes} onChangeText={set('routes')} error={errors.routes} multiline />

          <Text style={[styles.section, { color: theme.text, fontFamily: type.displayMedium }]}>{t('driver.details.emergencyTitle')}</Text>
          <TextField
            label={t('driver.details.emergencyName')}
            icon="person-outline"
            value={form.emergencyName}
            onChangeText={set('emergencyName')}
            error={errors.emergencyName}
            autoCapitalize="words"
          />
          <TextField
            label={t('driver.details.emergencyRelationship')}
            value={form.emergencyRelationship}
            onChangeText={set('emergencyRelationship')}
            error={errors.emergencyRelationship}
          />
          <TextField
            label={t('driver.details.emergencyPhone')}
            icon="call-outline"
            value={form.emergencyPhone}
            onChangeText={set('emergencyPhone')}
            error={errors.emergencyPhone}
            keyboardType="phone-pad"
          />
          {!locked && <Button label={t('driver.details.save')} icon="checkmark" loading={busy} onPress={save} />}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  formCard: { borderWidth: 1, borderRadius: 18, padding: 16 },
  form: { gap: 18 },
  locked: { opacity: 0.6 },
  section: { fontSize: 20, marginTop: 8 },
});
