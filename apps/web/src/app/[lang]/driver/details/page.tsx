'use client';

import { driverDetailsSchema, fieldErrors, todayIso } from '@freight/shared';
import { canEdit, loadRegistration, saveDetails, type Registration } from '@freight/shared/api';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button, Card, Chips, Field, Loading, Notice, TextArea } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { useT } from '@/lib/i18n-client';
import { useUserSession } from '@/lib/user-session';

type Form = {
  licenceNumber: string;
  licenceExpiry: string;
  experienceYears: string;
  freightExperience: string;
  regions: string[];
  routes: string;
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
};

/** Driver website: personal details, experience, regions and emergency contact (same rules as the app). */
export default function DriverDetailsPage() {
  const { lang, t } = useT();
  const router = useRouter();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [data, setData] = useState<Registration | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    loadRegistration(userId).then((r) => {
      setData(r);
      const p = r.profile;
      setForm({
        licenceNumber: p.licence_number ?? '',
        licenceExpiry: p.licence_expiry ?? '',
        experienceYears: p.driving_experience_years != null ? String(p.driving_experience_years) : '',
        freightExperience: p.freight_experience ?? '',
        regions: p.familiar_regions ?? [],
        routes: p.familiar_routes ?? '',
        emergencyName: p.emergency_contact_name ?? '',
        emergencyRelationship: p.emergency_contact_relationship ?? '',
        emergencyPhone: p.emergency_contact_phone ?? '',
      });
    }, () => setMessage('errors.network'));
  }, [userId]);

  async function save() {
    if (!form || !userId) return;
    setAttempted(true);
    const parsed = driverDetailsSchema.safeParse(form);
    if (!parsed.success) return;
    setBusy(true);
    const v = parsed.data;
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
    if (error) setMessage(error);
    else router.push(`/${lang}/driver`);
  }

  const locked = data ? !canEdit(data.profile.approval_status) : false;
  const check = form ? driverDetailsSchema.safeParse(form) : null;
  const errors = attempted && check && !check.success ? fieldErrors(check.error) : {};
  const err = (k: string) => (errors[k] ? t(errors[k]) : null);
  const set = (k: keyof Form) => (v: string | string[]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  return (
    <UserShell role="driver" active="/driver" path="/driver/details" back={{ href: '/driver', label: t('web.shell.overview') }} title={t('driver.details.title')}>
      {!form && !message && <Loading />}
      <div className="mb-5 grid gap-3 empty:hidden">
        {message && <Notice tone="error">{t(message)}</Notice>}
        {locked && <Notice tone="info">{t('driver.details.locked')}</Notice>}
      </div>
      {form && data && (
        <fieldset disabled={locked} className="grid gap-5 lg:grid-cols-2">
          <Card>
            <Field label={t('driver.details.licenceNumber')} value={form.licenceNumber} onChange={(e) => set('licenceNumber')(e.target.value)} error={err('licenceNumber')} />
            <Field label={t('driver.details.licenceExpiry')} type="date" min={todayIso()} value={form.licenceExpiry} onChange={(e) => set('licenceExpiry')(e.target.value)} error={err('licenceExpiry')} />
            <Field label={t('driver.details.experienceYears')} inputMode="numeric" value={form.experienceYears} onChange={(e) => set('experienceYears')(e.target.value)} error={err('experienceYears')} />
            <TextArea label={t('driver.details.freightExperience')} hint={t('driver.details.freightExperienceHint')} value={form.freightExperience} onChange={(e) => set('freightExperience')(e.target.value)} error={err('freightExperience')} />
            <TextArea label={t('driver.details.routes')} value={form.routes} onChange={(e) => set('routes')(e.target.value)} error={err('routes')} />
          </Card>
          <Card>
            <Chips label={t('driver.details.regions')} multiple options={data.regions.map((r) => ({ value: r, label: t(`region.${r}`) }))} value={form.regions} onChange={(v) => set('regions')(v)} error={err('regions')} />
            <p className="font-semibold">{t('driver.details.emergencyTitle')}</p>
            <Field label={t('driver.details.emergencyName')} value={form.emergencyName} onChange={(e) => set('emergencyName')(e.target.value)} error={err('emergencyName')} />
            <Field label={t('driver.details.emergencyRelationship')} value={form.emergencyRelationship} onChange={(e) => set('emergencyRelationship')(e.target.value)} error={err('emergencyRelationship')} />
            <Field label={t('driver.details.emergencyPhone')} type="tel" value={form.emergencyPhone} onChange={(e) => set('emergencyPhone')(e.target.value)} error={err('emergencyPhone')} />
            <Button busy={busy} onClick={save}>
              {t('driver.details.save')}
            </Button>
          </Card>
        </fieldset>
      )}
    </UserShell>
  );
}
