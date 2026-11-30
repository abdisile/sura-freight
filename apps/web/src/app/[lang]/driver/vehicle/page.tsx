'use client';

import { fieldErrors, vehicleSchema } from '@freight/shared';
import { canEdit, loadRegistration, saveVehicle, type Registration } from '@freight/shared/api';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button, Card, Chips, Field, Loading, Notice } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { useT } from '@/lib/i18n-client';
import { useUserSession } from '@/lib/user-session';

type Form = {
  categoryCode: string;
  brand: string;
  model: string;
  plate: string;
  capacity: string;
  capacityUnit: 'kg' | 't';
  length: string;
  width: string;
  height: string;
  odometer: string;
  odometerUnit: 'km' | 'mi';
};

/** Driver website: the vehicle (capacity stored in kg, D-16). */
export default function DriverVehiclePage() {
  const { lang, t } = useT();
  const router = useRouter();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [data, setData] = useState<Registration | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [plateTaken, setPlateTaken] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    loadRegistration(userId).then((r) => {
      setData(r);
      const v = r.vehicle;
      setForm({
        categoryCode: v?.category_code ?? '',
        brand: v?.brand ?? '',
        model: v?.model ?? '',
        plate: v?.plate_number ?? '',
        capacity: v ? String(v.capacity_kg) : '',
        capacityUnit: 'kg',
        length: v?.cargo_length_cm ? String(v.cargo_length_cm) : '',
        width: v?.cargo_width_cm ? String(v.cargo_width_cm) : '',
        height: v?.cargo_height_cm ? String(v.cargo_height_cm) : '',
        odometer: v ? String(v.odometer) : '',
        odometerUnit: v?.odometer_unit ?? 'km',
      });
    }, () => setMessage('errors.network'));
  }, [userId]);

  async function save() {
    if (!form || !userId || !data) return;
    setAttempted(true);
    const parsed = vehicleSchema.safeParse(form);
    if (!parsed.success) return;
    setBusy(true);
    const v = parsed.data;
    const error = await saveVehicle(userId, data.vehicle?.id ?? null, {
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
    if (error === 'errors.plateTaken') setPlateTaken(form.plate);
    else if (error) setMessage(error);
    else router.push(`/${lang}/driver`);
  }

  const locked = data ? !canEdit(data.profile.approval_status) : false;
  const check = form ? vehicleSchema.safeParse(form) : null;
  const errors: Record<string, string> = attempted && check && !check.success ? fieldErrors(check.error) : {};
  if (form && plateTaken && plateTaken === form.plate) errors.plate = 'errors.plateTaken';
  const err = (k: string) => (errors[k] ? t(errors[k]) : null);
  const set = (k: keyof Form) => (v: string) => setForm((f) => (f ? { ...f, [k]: v } : f));

  return (
    <UserShell role="driver" active="/driver" path="/driver/vehicle" back={{ href: '/driver', label: t('web.shell.overview') }} title={t('driver.vehicle.title')}>
      {!form && !message && <Loading />}
      <div className="mb-5 grid gap-3 empty:hidden">
        {message && <Notice tone="error">{t(message)}</Notice>}
        {locked && <Notice tone="info">{t('driver.details.locked')}</Notice>}
      </div>
      {form && data && (
        <fieldset disabled={locked} className="grid gap-5 lg:grid-cols-2">
          <Card>
            <Chips label={t('driver.vehicle.category')} options={data.categories.map((c) => ({ value: c, label: t(`vehicleCategory.${c}`) }))} value={form.categoryCode ? [form.categoryCode] : []} onChange={(v) => set('categoryCode')(v[0] ?? '')} error={err('categoryCode')} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('driver.vehicle.brand')} value={form.brand} onChange={(e) => set('brand')(e.target.value)} error={err('brand')} />
              <Field label={t('driver.vehicle.model')} value={form.model} onChange={(e) => set('model')(e.target.value)} error={err('model')} />
            </div>
            <Field label={t('driver.vehicle.plate')} hint={t('driver.vehicle.plateHint')} value={form.plate} onChange={(e) => set('plate')(e.target.value)} error={err('plate')} />
          </Card>
          <Card>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <Field label={t('driver.vehicle.capacity')} inputMode="decimal" value={form.capacity} onChange={(e) => set('capacity')(e.target.value)} error={err('capacity')} />
              <Chips options={[{ value: 'kg', label: t('driver.vehicle.unitKg') }, { value: 't', label: t('driver.vehicle.unitTonnes') }]} value={[form.capacityUnit]} onChange={(v) => v[0] && set('capacityUnit')(v[0])} />
            </div>
            <p className="text-sm font-semibold">{t('driver.vehicle.dimensions')}</p>
            <div className="grid grid-cols-3 gap-3">
              {(['length', 'width', 'height'] as const).map((d) => (
                <Field key={d} label={t(`driver.vehicle.${d}`)} inputMode="numeric" value={form[d]} onChange={(e) => set(d)(e.target.value)} error={err(d)} />
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <Field label={t('driver.vehicle.odometer')} inputMode="numeric" value={form.odometer} onChange={(e) => set('odometer')(e.target.value)} error={err('odometer')} />
              <Chips options={[{ value: 'km', label: t('driver.vehicle.unitKm') }, { value: 'mi', label: t('driver.vehicle.unitMi') }]} value={[form.odometerUnit]} onChange={(v) => v[0] && set('odometerUnit')(v[0])} />
            </div>
            <Button busy={busy} onClick={save}>
              {t('driver.details.save')}
            </Button>
          </Card>
        </fieldset>
      )}
    </UserShell>
  );
}
