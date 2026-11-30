import { fieldErrors, vehicleSchema } from '@freight/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/curved-header';
import { SkeletonList } from '@/components/ui';
import { Button } from '@/components/button';
import { ChoiceChips } from '@/components/choice-chips';
import { FormMessage } from '@/components/form-message';
import { TextField } from '@/components/text-field';
import { cardShadow } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { loadRegistration, saveVehicle } from '@/lib/driver-api';
import { lockReason } from '@/lib/driver-lock';

/** Driver's vehicle: type, brand, model, plate, capacity (kg or tonnes), cargo space, mileage. */
export default function DriverVehicleScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session } = useAuth();
  const userId = session?.user.id ?? '';

  const [loaded, setLoaded] = useState(false);
  const [lockKey, setLockKey] = useState<string | null>(null);
  const locked = !!lockKey;
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [form, setForm] = useState({
    categoryCode: '',
    brand: '',
    model: '',
    plate: '',
    capacity: '',
    capacityUnit: 'kg' as 'kg' | 't',
    length: '',
    width: '',
    height: '',
    odometer: '',
    odometerUnit: 'km' as 'km' | 'mi',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadRegistration(userId)
      .then(({ profile, vehicle, categories: codes }) => {
        setCategories(codes);
        setLockKey(lockReason(profile.approval_status, vehicle?.status === 'approved'));
        if (vehicle) {
          setVehicleId(vehicle.id);
          setForm({
            categoryCode: vehicle.category_code,
            brand: vehicle.brand,
            model: vehicle.model,
            plate: vehicle.plate_number,
            capacity: String(vehicle.capacity_kg),
            capacityUnit: 'kg',
            length: vehicle.cargo_length_cm?.toString() ?? '',
            width: vehicle.cargo_width_cm?.toString() ?? '',
            height: vehicle.cargo_height_cm?.toString() ?? '',
            odometer: String(vehicle.odometer),
            odometerUnit: vehicle.odometer_unit,
          });
        }
        setLoaded(true);
      })
      .catch(() => setFormError('errors.network'));
  }, [userId]);

  const set = (key: keyof typeof form) => (value: string) => {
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
    const parsed = vehicleSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    const v = parsed.data;
    setBusy(true);
    const error = await saveVehicle(userId, vehicleId, {
      category_code: v.categoryCode,
      brand: v.brand,
      model: v.model,
      plate_number: v.plate,
      capacity_kg: v.capacityKg,
      cargo_length_cm: v.length,
      cargo_width_cm: v.width,
      cargo_height_cm: v.height,
      odometer: v.odometer,
      odometer_unit: v.odometerUnit,
    });
    setBusy(false);
    if (error === 'errors.plateTaken') setErrors({ plate: error });
    else if (error) setFormError(error);
    else router.back();
  }

  return (
    <Screen back title={t('driver.vehicle.title')}>
      {!loaded && !formError && <SkeletonList count={2} />}
      {formError && <FormMessage tone="error">{t(formError)}</FormMessage>}
      {lockKey && <FormMessage tone="info">{t(lockKey)}</FormMessage>}
      {loaded && (
        <View pointerEvents={locked ? 'none' : 'auto'} style={[styles.form, styles.formCard, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme), locked && styles.locked]}>
          <ChoiceChips
            label={t('driver.vehicle.category')}
            options={categories.map((code) => ({ value: code, label: t(`vehicleCategory.${code}`) }))}
            value={form.categoryCode ? [form.categoryCode] : []}
            onChange={(next) => set('categoryCode')(next[0] ?? '')}
            error={errors.categoryCode}
            errorText={errors.categoryCode ? t(errors.categoryCode) : undefined}
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField label={t('driver.vehicle.brand')} value={form.brand} onChangeText={set('brand')} error={errors.brand} autoCapitalize="words" />
            </View>
            <View style={styles.flex}>
              <TextField label={t('driver.vehicle.model')} value={form.model} onChangeText={set('model')} error={errors.model} autoCapitalize="characters" />
            </View>
          </View>
          <TextField
            label={t('driver.vehicle.plate')}
            hint={t('driver.vehicle.plateHint')}
            icon="pricetag-outline"
            value={form.plate}
            onChangeText={set('plate')}
            error={errors.plate}
            autoCapitalize="characters"
            autoCorrect={false}
          />

          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField
                label={t('driver.vehicle.capacity')}
                icon="barbell-outline"
                value={form.capacity}
                onChangeText={set('capacity')}
                error={errors.capacity}
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.unit}>
              <ChoiceChips
                options={[
                  { value: 'kg', label: t('driver.vehicle.unitKg') },
                  { value: 't', label: t('driver.vehicle.unitTonnes') },
                ]}
                value={[form.capacityUnit]}
                onChange={(next) => set('capacityUnit')(next[0] ?? 'kg')}
              />
            </View>
          </View>

          <Text style={[styles.section, { color: theme.text, fontFamily: type.bodyMedium }]}>{t('driver.vehicle.dimensions')}</Text>
          <View style={styles.row}>
            {(['length', 'width', 'height'] as const).map((key) => (
              <View key={key} style={styles.flex}>
                <TextField label={t(`driver.vehicle.${key}`)} value={form[key]} onChangeText={set(key)} error={errors[key]} keyboardType="number-pad" />
              </View>
            ))}
          </View>

          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField
                label={t('driver.vehicle.odometer')}
                icon="speedometer-outline"
                value={form.odometer}
                onChangeText={set('odometer')}
                error={errors.odometer}
                keyboardType="number-pad"
              />
            </View>
            <View style={styles.unit}>
              <ChoiceChips
                options={[
                  { value: 'km', label: t('driver.vehicle.unitKm') },
                  { value: 'mi', label: t('driver.vehicle.unitMi') },
                ]}
                value={[form.odometerUnit]}
                onChange={(next) => set('odometerUnit')(next[0] ?? 'km')}
              />
            </View>
          </View>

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
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  flex: { flex: 1 },
  unit: { paddingTop: 28 },
  section: { fontSize: 14, marginBottom: -8 },
});
