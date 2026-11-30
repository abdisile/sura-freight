'use client';

import { bidSchema, fieldErrors, formatSantim, todayIso } from '@freight/shared';
import { loadJob, placeBid, type Job, type MyBid, type OwnVehicle } from '@freight/shared/api';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { Countdown } from '@/components/app/Countdown';
import { Button, Card, Chips, Field, Line, Loading, Notice, StatusChip, TextArea } from '@/components/app/ui';
import { PageHero, UserShell } from '@/components/app/UserShell';
import { Icon } from '@/components/icons';
import { formatDay, formatMoment } from '@/lib/format';
import { useNowEverySecond } from '@/lib/clock';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';

/** Driver website: one job (area level only) with the bid form, or the driver's bid once placed. */
export function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const { lang, t } = useT();
  const [data, setData] = useState<{ job: Job | null; bid: MyBid | null; vehicles: OwnVehicle[] } | null>(null);
  const [form, setForm] = useState({ price: '', vehicleId: '', availableFrom: '', note: '' });
  const [attempted, setAttempted] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    loadJob(id).then(setData, () => setMessage('errors.network'));
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh([{ table: 'job_posts', filter: `id=eq.${id}` }, { table: 'bids', filter: `job_post_id=eq.${id}` }], load);

  const job = data?.job;
  const fitting = (data?.vehicles ?? []).filter((v) => !job || (Number(v.capacity_kg) >= Number(job.weight_kg) && (!job.required_vehicle_category || v.category_code === job.required_vehicle_category)));
  const vehicleId = form.vehicleId || (fitting.length === 1 ? fitting[0].id : '');
  // Ticks every second (one shared timer): the countdown and the bid form close exactly at the deadline.
  const now = useNowEverySecond();
  const open = !!job && job.status === 'open' && new Date(job.bid_deadline).getTime() > now;

  async function submit() {
    if (!job) return;
    setAttempted(true);
    const parsed = bidSchema(todayIso()).safeParse({ ...form, vehicleId });
    if (!parsed.success) return;
    setBusy(true);
    const error = await placeBid({ jobId: job.id, vehicleId: parsed.data.vehicleId, priceSantim: parsed.data.price, availableFrom: parsed.data.availableFrom, note: parsed.data.note });
    setBusy(false);
    setMessage(error);
    if (!error) load();
  }
  // Once tried, errors follow the typing (a fixed field loses its error at once).
  const check = bidSchema(todayIso()).safeParse({ ...form, vehicleId });
  const errors = attempted && !check.success ? fieldErrors(check.error) : {};
  const err = (k: string) => (errors[k] ? t(errors[k]) : null);

  return (
    <UserShell
      role="driver"
      active="/driver/jobs"
      path={`/driver/jobs/${id}`}
      back={{ href: '/driver/jobs', label: t('nav.driver.jobs') }}
      crumb={job?.job_code}
      hero={
        job ? (
          <PageHero
            eyebrow={<span className="num">{job.job_code}</span>}
            title={
              <>
                {job.pickup_city} <span className="text-sun">→</span> {job.delivery_city}
              </>
            }
            body={job.goods_summary}
          >
            {open ? (
              <Countdown deadline={job.bid_deadline} now={now} long />
            ) : (
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-[#1640b8]">{t('jobs.closed')}</span>
            )}
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold text-white">
              <Icon name="clock" size={15} />
              {formatDay(job.collection_date, lang)} · {t(`request.windows.${job.collection_window}`)}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold text-white">
              <Icon name="package" size={15} />
              {Number(job.weight_kg).toLocaleString()} kg
            </span>
          </PageHero>
        ) : undefined
      }
      title={job ? undefined : t('jobs.title')}
    >
      {!data && !message && <Loading />}
      {data && !job && <Notice tone="info">{t('jobs.gone')}</Notice>}
      {job && data && (
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <Card title={t('jobs.title')}>
            <p className="font-medium text-ink">{job.goods_summary}</p>
            <Line label={t('request.goods.category')} value={t(`cargo.${job.cargo_category}`)} />
            <Line label={t('request.goods.weight')} value={`${Number(job.weight_kg).toLocaleString()} kg`} />
            <Line label={t('request.goods.quantity')} value={String(job.quantity)} />
            <Line label={t('jobs.vehicleNeeded')} value={job.required_vehicle_category ? t(`vehicleCategory.${job.required_vehicle_category}`) : t('admin.shipments.anyVehicle')} />
            <Line label={t('request.steps.pickup')} value={`${job.pickup_city}, ${t(`region.${job.pickup_region}`)}`} />
            <Line label={t('request.steps.delivery')} value={`${job.delivery_city}, ${t(`region.${job.delivery_region}`)}`} />
            {job.approx_distance_km && <Line label={t('admin.shipments.distance')} value={`~${job.approx_distance_km} km`} />}
            <Line label={t('jobs.collection')} value={`${formatDay(job.collection_date, lang)} · ${t(`request.windows.${job.collection_window}`)}`} />
            <Line label={t('jobs.deadline')} value={formatMoment(job.bid_deadline, lang)} />
            <p className="text-sm text-muted">{t('jobs.exactLater')}</p>
          </Card>
          {data.bid ? (
            <Card title={t('jobs.yourBid')} action={<StatusChip status={data.bid.status}>{t(`jobs.bidStatus.${data.bid.status}`)}</StatusChip>}>
              <div className="bg-hero hero-circles relative overflow-hidden rounded-2xl p-5">
                <p className="num text-3xl font-bold text-white">{formatSantim(data.bid.price_santim)}</p>
              </div>
              <p className="text-sm text-muted">{t('jobs.availableFrom', { date: formatDay(data.bid.available_from, lang) })}</p>
              {data.bid.note && <p className="text-sm">“{data.bid.note}”</p>}
              <p className="text-sm text-muted">{t(`jobs.bidStatusBody.${data.bid.status}`)}</p>
            </Card>
          ) : open ? (
            <Card title={t('jobs.placeBid')}>
              <Field label={t('jobs.price')} hint={t('jobs.priceHint')} inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} error={err('price')} />
              {fitting.length === 0 ? (
                <Notice tone="error">{t('jobs.noFittingVehicle')}</Notice>
              ) : (
                <Chips label={t('jobs.vehicle')} options={fitting.map((v) => ({ value: v.id, label: `${t(`vehicleCategory.${v.category_code}`)} · ${v.plate_number}` }))} value={vehicleId ? [vehicleId] : []} onChange={(v) => setForm({ ...form, vehicleId: v[0] ?? '' })} error={err('vehicleId')} />
              )}
              <Field label={t('jobs.availableFromLabel')} type="date" min={todayIso()} value={form.availableFrom} onChange={(e) => setForm({ ...form, availableFrom: e.target.value })} error={err('availableFrom')} />
              <TextArea label={t('jobs.note')} hint={t('jobs.noteHint')} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} error={err('note')} />
              {message && <Notice tone="error">{t(message)}</Notice>}
              <Button busy={busy} disabled={fitting.length === 0} onClick={submit}>
                {t('jobs.sendBid')}
              </Button>
              <p className="text-sm text-muted">{t('jobs.bidPrivate')}</p>
            </Card>
          ) : (
            <Notice tone="info">{t('jobs.closedNoBid')}</Notice>
          )}
        </div>
      )}
    </UserShell>
  );
}
