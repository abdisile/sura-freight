'use client';

import { earliestCollectionDate, fieldErrors, goodsSchema, placeSchema, PREFERRED_WINDOWS, scheduleSchema, shipmentPayload } from '@freight/shared';
import { loadFormOptions, submitShipment, type FormOptions } from '@freight/shared/api';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { Button, Card, Chips, Field, fileInputClass, Loading, Notice, TextArea } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { useT } from '@/lib/i18n-client';
import { uploadFile, UploadError } from '@/lib/upload';

type PlaceForm = { mapsUrl: string; lat: string; lng: string; region: string; city: string; directions: string };
const emptyPlace: PlaceForm = { mapsUrl: '', lat: '', lng: '', region: '', city: '', directions: '' };
const MAX_PHOTOS = 8;

/** Customer website: a new shipment request (same rules as the app, checked again by the server). */
export default function NewRequestPage() {
  const { lang, t } = useT();
  const router = useRouter();
  const [options, setOptions] = useState<FormOptions | null>(null);
  // One key per request form: sending again after a lost answer returns the same booking (M7.6).
  const clientKey = useRef<string | null>(null);
  const [goods, setGoods] = useState({ description: '', cargoCategory: '', weight: '', weightUnit: 'kg' as 'kg' | 't', length: '', width: '', height: '', quantity: '1' });
  const [pickup, setPickup] = useState<PlaceForm>(emptyPlace);
  const [delivery, setDelivery] = useState<PlaceForm>(emptyPlace);
  const [schedule, setSchedule] = useState({ date: '', window: '', handlingNotes: '' });
  const [photos, setPhotos] = useState<File[]>([]);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [entitled, setEntitled] = useState(false);
  // After the first attempt, errors are re-checked as the person types (fixed ones disappear).
  const [attempted, setAttempted] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadFormOptions().then(setOptions, () => setMessage('errors.network'));
  }, []);

  const checkAll = () => ({
    goods: goodsSchema.safeParse(goods),
    pickup: placeSchema.safeParse(pickup),
    delivery: placeSchema.safeParse(delivery),
    schedule: scheduleSchema(options?.minLeadHours ?? 24).safeParse(schedule),
  });
  const errors: Record<string, Record<string, string>> = attempted
    ? Object.fromEntries(Object.entries(checkAll()).map(([k, r]) => [k, r.success ? {} : fieldErrors(r.error)]))
    : {};

  async function submit() {
    setAttempted(true);
    const checks = checkAll();
    if (!checks.goods.success || !checks.pickup.success || !checks.delivery.success || !checks.schedule.success) {
      setMessage('request.fixErrors');
      return;
    }
    if (!entitled) {
      setMessage('request.errors.entitlement');
      return;
    }
    setBusy(true);
    setMessage(null);
    clientKey.current ??= crypto.randomUUID();
    const created = await submitShipment(shipmentPayload(checks.goods.data, checks.pickup.data, checks.delivery.data, checks.schedule.data), clientKey.current);
    if ('errorKey' in created) {
      setBusy(false);
      setMessage(created.errorKey);
      return;
    }
    // The request exists now; its photos and receipt go into its folder.
    const files: [File, 'shipment-photos' | 'goods-receipts'][] = [...photos.map((p) => [p, 'shipment-photos'] as [File, 'shipment-photos']), ...(receipt ? [[receipt, 'goods-receipts'] as [File, 'goods-receipts']] : [])];
    for (let i = 0; i < files.length; i++) {
      setProgress(t('web.uploadingFile', { n: i + 1, total: files.length }));
      try {
        await uploadFile(files[i][1], created.id, files[i][0]);
      } catch (err) {
        setMessage(err instanceof UploadError ? err.key : 'upload.errors.failed');
      }
    }
    router.replace(`/${lang}/customer/bookings/${created.id}`);
  }

  const place = (kind: 'pickup' | 'delivery', value: PlaceForm, setValue: (v: PlaceForm) => void) => {
    const e = errors[kind] ?? {};
    const err = (k: string) => (e[k] ? t(e[k]) : null);
    return (
      <Card title={<StepTitle n={kind === 'pickup' ? 2 : 3}>{t(`request.steps.${kind}`)}</StepTitle>}>
        <p className="text-sm text-muted">{t(`request.place.${kind}Intro`)}</p>
        <Chips label={t('request.place.region')} options={(options?.regions ?? []).map((r) => ({ value: r, label: t(`region.${r}`) }))} value={value.region ? [value.region] : []} onChange={(v) => setValue({ ...value, region: v[0] ?? '' })} error={err('region')} />
        <Field label={t('request.place.city')} value={value.city} onChange={(ev) => setValue({ ...value, city: ev.target.value })} error={err('city')} />
        <TextArea label={t('request.place.directions')} hint={t('request.place.directionsHint')} value={value.directions} onChange={(ev) => setValue({ ...value, directions: ev.target.value })} error={err('directions')} />
        <Field label={t('request.place.mapsUrl')} hint={t('request.place.mapsUrlHint')} type="url" value={value.mapsUrl} onChange={(ev) => setValue({ ...value, mapsUrl: ev.target.value })} error={err('mapsUrl')} />
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label={t('request.place.lat')} inputMode="decimal" value={value.lat} onChange={(ev) => setValue({ ...value, lat: ev.target.value })} error={err('lat')} />
          <Field label={t('request.place.lng')} inputMode="decimal" value={value.lng} onChange={(ev) => setValue({ ...value, lng: ev.target.value })} error={err('lng')} />
          <Button
            variant="ghost"
            onClick={() =>
              navigator.geolocation?.getCurrentPosition(
                (p) => setValue({ ...value, lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) }),
                () => setMessage('request.place.locationFailed'),
                { enableHighAccuracy: true, timeout: 15000 },
              )
            }
          >
            {t('request.place.useMyLocation')}
          </Button>
        </div>
      </Card>
    );
  };

  const g = errors.goods ?? {};
  const s = errors.schedule ?? {};
  return (
    <UserShell role="customer" active="/customer/new" path="/customer/new" title={t('nav.customer.newRequest')} subtitle={t('web.newRequest.subtitle')}>
      {!options && !message && <Loading />}
      {options && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title={<StepTitle n={1}>{t('request.steps.goods')}</StepTitle>}>
            <TextArea label={t('request.goods.description')} hint={t('request.goods.descriptionHint')} value={goods.description} onChange={(e) => setGoods({ ...goods, description: e.target.value })} error={g.description && t(g.description)} />
            <Chips label={t('request.goods.category')} options={options.categories.map((c) => ({ value: c, label: t(`cargo.${c}`) }))} value={goods.cargoCategory ? [goods.cargoCategory] : []} onChange={(v) => setGoods({ ...goods, cargoCategory: v[0] ?? '' })} error={g.cargoCategory && t(g.cargoCategory)} />
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <Field label={t('request.goods.weight')} inputMode="decimal" value={goods.weight} onChange={(e) => setGoods({ ...goods, weight: e.target.value })} error={g.weight && t(g.weight)} />
              <Chips options={[{ value: 'kg', label: t('driver.vehicle.unitKg') }, { value: 't', label: t('driver.vehicle.unitTonnes') }]} value={[goods.weightUnit]} onChange={(v) => v[0] && setGoods({ ...goods, weightUnit: v[0] as 'kg' | 't' })} />
            </div>
            <Field label={t('request.goods.quantity')} hint={t('request.goods.quantityHint')} inputMode="numeric" value={goods.quantity} onChange={(e) => setGoods({ ...goods, quantity: e.target.value })} error={g.quantity && t(g.quantity)} />
            <p className="text-sm font-semibold text-ink-2">{t('request.goods.size')}</p>
            <div className="grid grid-cols-3 gap-3">
              {(['length', 'width', 'height'] as const).map((d) => (
                <Field key={d} label={t(`driver.vehicle.${d}`)} inputMode="numeric" value={goods[d]} onChange={(e) => setGoods({ ...goods, [d]: e.target.value })} error={g[d] && t(g[d])} />
              ))}
            </div>
            <label className="grid gap-1.5">
              <span className="text-sm font-semibold text-ink-2">{t('request.goods.photos', { count: photos.length, max: MAX_PHOTOS })}</span>
              <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhotos(Array.from(e.target.files ?? []).slice(0, MAX_PHOTOS))} className={fileInputClass} />
            </label>
          </Card>

          <div className="grid content-start gap-5">
            {place('pickup', pickup, setPickup)}
            {place('delivery', delivery, setDelivery)}
          </div>

          <Card title={<StepTitle n={4}>{t('request.steps.schedule')}</StepTitle>}>
            <Field label={t('request.schedule.date')} hint={t('request.schedule.dateHint', { hours: options.minLeadHours })} type="date" min={earliestCollectionDate(options.minLeadHours)} value={schedule.date} onChange={(e) => setSchedule({ ...schedule, date: e.target.value })} error={s.date && t(s.date)} />
            <Chips label={t('request.schedule.window')} options={PREFERRED_WINDOWS.map((w) => ({ value: w, label: t(`request.windows.${w}`) }))} value={schedule.window ? [schedule.window] : []} onChange={(v) => setSchedule({ ...schedule, window: v[0] ?? '' })} error={s.window && t(s.window)} />
            <TextArea label={t('request.schedule.handling')} hint={t('request.schedule.handlingHint')} value={schedule.handlingNotes} onChange={(e) => setSchedule({ ...schedule, handlingNotes: e.target.value })} />
            <p className="text-sm text-muted">{t('request.schedule.noGuarantee')}</p>
          </Card>

          <Card title={<StepTitle n={5}>{t('request.steps.review')}</StepTitle>}>
            <label className="grid gap-1.5">
              <span className="text-sm font-semibold text-ink-2">{t('request.receipt')}</span>
              <span className="text-xs text-muted">{t('request.receiptHint')}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} className={fileInputClass} />
            </label>
            <label className="flex items-start gap-3 rounded-2xl border border-line bg-canvas p-4 text-sm text-ink-2">
              <input type="checkbox" checked={entitled} onChange={(e) => setEntitled(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
              {t('request.entitlement')}
            </label>
            {message && <Notice tone="error">{t(message)}</Notice>}
            {progress && busy && <p className="text-sm text-muted">{progress}</p>}
            <Button busy={busy} onClick={submit}>
              {t('request.submit')}
            </Button>
          </Card>
        </div>
      )}
      {!options && message && <Notice tone="error">{t(message)}</Notice>}
    </UserShell>
  );
}

/** A numbered step badge in front of a card title. */
function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="num grid h-8 w-8 place-items-center rounded-full bg-hero text-sm font-bold text-white">{n}</span>
      {children}
    </span>
  );
}
