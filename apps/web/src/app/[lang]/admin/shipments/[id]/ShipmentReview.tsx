'use client';

import { fallbackErrorKey, formatSantim, publishJobSchema, timeLeft } from '@freight/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';

import { DeliveryStep } from './DeliveryStep';
import { MoneyStep } from './MoneyStep';
import { formatDay, formatMoment } from '@/lib/format';

type Shipment = Record<string, string | number | boolean | null> & {
  id: string;
  reference: string;
  status: string;
  customer_id: string;
  weight_kg: number;
  quantity: number;
  cargo_category: string;
  coords_missing: boolean;
  admin_note: string | null;
};
type FileRow = { id: string; kind: 'goods_photo' | 'goods_receipt'; bucket: string; storage_path: string; mime_type: string; url?: string };
type History = { to_status: string; actor_role: string | null; reason: string | null; at: string };
type Job = { id: string; job_code: string; status: string; bid_deadline: string; goods_summary: string; required_vehicle_category: string | null };
type Bid = {
  id: string;
  driver_id: string;
  price_santim: number;
  available_from: string;
  note: string | null;
  status: string;
  created_at: string;
  driver: { name: string; phone: string | null; years: number | null };
  vehicle: { category: string; plate: string; capacity: number } | null;
};
type Data = {
  shipment: Shipment;
  customer: { full_name: string | null; phone: string | null };
  files: FileRow[];
  history: History[];
  job: Job | null;
  bids: Bid[];
  assignment: { driver_id: string; agreed_driver_price_santim: number; status: string } | null;
  vehicleCategories: string[];
};

async function fetchShipment(id: string): Promise<Data> {
  const supabase = createClient();
  const [shipment, files, history, job, assignment, categories, staffNote] = await Promise.all([
    supabase.from('shipments').select('*').eq('id', id).single(),
    supabase.from('shipment_files').select('id, kind, bucket, storage_path, mime_type').eq('shipment_id', id).order('created_at'),
    supabase.from('shipment_status_history').select('to_status, actor_role, reason, at').eq('shipment_id', id).order('at'),
    supabase.from('job_posts').select('id, job_code, status, bid_deadline, goods_summary, required_vehicle_category').eq('shipment_id', id).maybeSingle(),
    supabase.from('assignments').select('driver_id, agreed_driver_price_santim, status').eq('shipment_id', id).eq('status', 'active').maybeSingle(),
    supabase.from('vehicle_categories').select('code').order('sort_order'),
    // Staff-only table: customers can read every column of their own booking, so the note lives apart (M8.1).
    supabase.from('shipment_staff_notes').select('note').eq('shipment_id', id).maybeSingle(),
  ]);
  const error = shipment.error ?? files.error ?? history.error ?? job.error ?? assignment.error ?? categories.error ?? staffNote.error;
  if (error) throw error;
  const s = { ...(shipment.data as Omit<Shipment, 'admin_note'>), admin_note: (staffNote.data?.note as string | undefined) ?? null } as Shipment;

  // Private files: short-lived signed links (staff may read goods photos and receipts).
  const fileRows = (files.data ?? []) as FileRow[];
  await Promise.all(
    fileRows.map(async (f) => {
      const { data } = await supabase.storage.from(f.bucket).createSignedUrl(f.storage_path, 300);
      f.url = data?.signedUrl;
    }),
  );

  let bids: Bid[] = [];
  if (job.data) {
    const { data: rawBids, error: bidError } = await supabase
      .from('bids')
      .select('id, driver_id, vehicle_id, price_santim, available_from, note, status, created_at')
      .eq('job_post_id', job.data.id)
      .neq('status', 'withdrawn')
      .order('price_santim');
    if (bidError) throw bidError;
    const driverIds = (rawBids ?? []).map((b) => b.driver_id as string);
    const vehicleIds = (rawBids ?? []).map((b) => b.vehicle_id as string);
    const [people, drivers, vehicles] = driverIds.length
      ? await Promise.all([
          supabase.from('profiles').select('id, full_name, phone').in('id', driverIds),
          supabase.from('driver_profiles').select('user_id, driving_experience_years').in('user_id', driverIds),
          supabase.from('vehicles').select('id, category_code, plate_number, capacity_kg').in('id', vehicleIds),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];
    bids = (rawBids ?? []).map((b) => {
      const person = (people.data ?? []).find((p) => p.id === b.driver_id);
      const driver = (drivers.data ?? []).find((d) => d.user_id === b.driver_id);
      const vehicle = (vehicles.data ?? []).find((v) => v.id === b.vehicle_id);
      return {
        ...(b as Omit<Bid, 'driver' | 'vehicle'>),
        driver: { name: (person?.full_name as string) || '—', phone: (person?.phone as string) ?? null, years: (driver?.driving_experience_years as number) ?? null },
        vehicle: vehicle ? { category: vehicle.category_code as string, plate: vehicle.plate_number as string, capacity: Number(vehicle.capacity_kg) } : null,
      };
    });
  }

  const { data: customer } = await supabase.from('profiles').select('full_name, phone').eq('id', s.customer_id).single();
  return {
    shipment: s,
    customer: (customer as Data['customer']) ?? { full_name: null, phone: null },
    files: fileRows,
    history: (history.data ?? []) as History[],
    job: (job.data as Job) ?? null,
    bids,
    assignment: (assignment.data as Data['assignment']) ?? null,
    vehicleCategories: (categories.data ?? []).map((c) => c.code as string),
  };
}

const inHours = (hours: number) => {
  const d = new Date(Date.now() + hours * 3_600_000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
};

/** Staff review of one request: details, files, timeline, note, and the next step for its status. */
export function ShipmentReview() {
  const { id } = useParams<{ id: string }>();
  const { lang, t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const [data, setData] = useState<Data | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [publish, setPublish] = useState<{ goodsSummary: string; requiredVehicleCategory: string; approxDistanceKm: string; bidDeadline: string } | null>(null);
  const [publishErrors, setPublishErrors] = useState<Record<string, string>>({});
  const [confirmBid, setConfirmBid] = useState<string | null>(null);

  const apply = useCallback((next: Data) => {
    setData(next);
    setLoadFailed(false);
  }, []);
  const reload = useCallback(() => {
    fetchShipment(id).then(apply, () => setLoadFailed(true));
  }, [id, apply]);
  useEffect(() => {
    if (ready) fetchShipment(id).then(apply, () => setLoadFailed(true));
  }, [ready, id, apply]);

  // Live: status changes, uploads, new bids and other staff actions appear without reloading.
  const jobId = data?.job?.id;
  useLiveRefresh(
    ready
      ? [
          { table: 'shipments', filter: `id=eq.${id}` },
          { table: 'shipment_files', filter: `shipment_id=eq.${id}` },
          { table: 'shipment_staff_notes', filter: `shipment_id=eq.${id}` },
          { table: 'job_posts', filter: `shipment_id=eq.${id}` },
          ...(jobId ? [{ table: 'bids', filter: `job_post_id=eq.${jobId}` }] : []),
        ]
      : null,
    reload,
  );
  const day = (iso: string) => formatDay(String(iso), lang);
  const moment = (iso: string) => formatMoment(iso, lang);

  function explain(error: { code?: string; hint?: string; message?: string }) {
    if (error.code === '42501') return t('admin.review.errors.notAllowed');
    const known = ['invalid_transition', 'summary_required', 'deadline_past', 'receipt_required', 'bid_not_available', 'job_not_open', 'driver_not_eligible', 'vehicle_not_eligible', 'too_long'];
    return known.includes(error.hint ?? '') ? t(`admin.shipments.errors.${error.hint}`) : t(fallbackErrorKey(error));
  }

  async function run(action: string, call: () => PromiseLike<{ error: { code?: string; hint?: string } | null }>, done: string) {
    setBusy(action);
    setMessage(null);
    const { error } = await call();
    setBusy(null);
    if (error) setMessage({ tone: 'error', text: explain(error) });
    else {
      setMessage({ tone: 'success', text: t(done) });
      reload();
    }
  }

  if (!data) {
    return (
      <AdminShell active="shipments" title={t('admin.shipments.title')} path={`/shipments/${id}`}>
        {loadFailed ? <p role="alert" className="text-sm text-danger">{t('errors.network')}</p> : <p className="text-sm text-muted" aria-busy="true">…</p>}
      </AdminShell>
    );
  }

  const s = data.shipment;
  const supabase = createClient();
  const photos = data.files.filter((f) => f.kind === 'goods_photo');
  const receipts = data.files.filter((f) => f.kind === 'goods_receipt');
  const noteValue = note ?? s.admin_note ?? '';
  const form = publish ?? {
    goodsSummary: `${s.quantity} × ${t(`cargo.${s.cargo_category}`)}, ${Number(s.weight_kg).toLocaleString()} kg`,
    requiredVehicleCategory: '',
    approxDistanceKm: '',
    bidDeadline: inHours(24),
  };
  const left = data.job ? timeLeft(data.job.bid_deadline) : null;
  const selected = data.bids.find((b) => b.status === 'selected');

  return (
    <AdminShell active="shipments" title={s.reference} subtitle={t(`admin.shipments.statuses.${s.status}`)} path={`/shipments/${id}`}>
      <Link href={`/${lang}/admin/shipments`} className="text-sm text-muted hover:text-current">
        ← {t('admin.shipments.title')}
      </Link>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="grid content-start gap-6">
          <Card title={t('admin.shipments.customer')}>
            <Item label={t('admin.drivers.name')} value={data.customer.full_name} />
            <Item label={t('admin.drivers.phone')} value={data.customer.phone} />
          </Card>

          <Card title={t('admin.shipments.goods')}>
            <Item label={t('admin.shipments.description')} value={s.goods_description as string} />
            <Item label={t('request.goods.category')} value={t(`cargo.${s.cargo_category}`)} />
            <Item label={t('request.goods.weight')} value={`${Number(s.weight_kg).toLocaleString()} kg`} />
            <Item label={t('request.goods.quantity')} value={String(s.quantity)} />
            <Item label={t('admin.shipments.size')} value={s.length_cm ? `${s.length_cm} × ${s.width_cm} × ${s.height_cm} cm` : null} />
            <Item label={t('request.schedule.handling')} value={s.handling_notes as string} />
            {photos.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {photos.map((p) =>
                  p.url ? (
                    <a key={p.id} href={p.url} target="_blank" rel="noreferrer noopener" className="block overflow-hidden rounded-xl border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived private link */}
                      <img src={p.url} alt={t('request.photo')} className="aspect-square w-full object-cover" />
                    </a>
                  ) : null,
                )}
              </div>
            )}
            <Item
              label={t('request.receipt')}
              value={receipts.length ? null : t('admin.shipments.noReceipt')}
              extra={receipts.map((r, i) =>
                r.url ? (
                  <a key={r.id} href={r.url} target="_blank" rel="noreferrer noopener" className="mr-3 font-semibold underline">
                    {t('admin.shipments.openReceipt', { n: i + 1 })}
                  </a>
                ) : null,
              )}
            />
          </Card>

          {(['pickup', 'delivery'] as const).map((kind) => (
            <Card key={kind} title={t(`request.steps.${kind}`)}>
              <Item label={t('request.place.city')} value={`${s[`${kind}_city`]}, ${t(`region.${s[`${kind}_region`]}`)}`} />
              <Item label={t('request.place.directions')} value={s[`${kind}_directions`] as string} />
              <Item label={t('admin.shipments.coordinates')} value={s[`${kind}_lat`] != null ? `${s[`${kind}_lat`]}, ${s[`${kind}_lng`]}` : null} warn={s[`${kind}_lat`] == null} />
              <Item label={t('request.place.mapsUrl')} value={s[`${kind}_maps_url`] as string} />
            </Card>
          ))}

          <Card title={t('request.steps.schedule')}>
            <Item label={t('request.schedule.date')} value={`${day(s.preferred_collection_date as string)} · ${t(`request.windows.${s.preferred_window}`)}`} />
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card title={t('admin.shipments.nextStep')}>
            {s.status === 'submitted' && (
              <>
                <p className="mb-4 text-sm text-muted">{t('admin.shipments.startReviewHint')}</p>
                <Primary busy={busy === 'start'} onClick={() => run('start', () => supabase.rpc('admin_start_review', { p_shipment_id: id }), 'admin.shipments.done.started')}>
                  {t('admin.shipments.startReview')}
                </Primary>
              </>
            )}

            {s.status === 'under_review' && (
              <form
                className="grid gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = publishJobSchema.safeParse(form);
                  if (!parsed.success) {
                    setPublishErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
                    return;
                  }
                  setPublishErrors({});
                  void run(
                    'publish',
                    () =>
                      supabase.rpc('admin_publish_job', {
                        p_shipment_id: id,
                        p: {
                          goods_summary: parsed.data.goodsSummary,
                          required_vehicle_category: parsed.data.requiredVehicleCategory,
                          approx_distance_km: parsed.data.approxDistanceKm,
                          bid_deadline: parsed.data.bidDeadline,
                        },
                      }),
                    'admin.shipments.done.published',
                  );
                }}
              >
                <p className="text-sm text-muted">{t('admin.shipments.publishHint')}</p>
                <Field label={t('admin.shipments.goodsSummary')} hint={t('admin.shipments.goodsSummaryHint')} error={publishErrors.goodsSummary && t(publishErrors.goodsSummary)}>
                  <textarea
                    rows={2}
                    value={form.goodsSummary}
                    onChange={(e) => setPublish({ ...form, goodsSummary: e.target.value })}
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label={t('admin.shipments.vehicleType')}>
                    <select
                      value={form.requiredVehicleCategory}
                      onChange={(e) => setPublish({ ...form, requiredVehicleCategory: e.target.value })}
                      className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
                    >
                      <option value="">{t('admin.shipments.anyVehicle')}</option>
                      {data.vehicleCategories.map((c) => (
                        <option key={c} value={c}>
                          {t(`vehicleCategory.${c}`)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('admin.shipments.distance')} error={publishErrors.approxDistanceKm && t(publishErrors.approxDistanceKm)}>
                    <input
                      inputMode="numeric"
                      value={form.approxDistanceKm}
                      onChange={(e) => setPublish({ ...form, approxDistanceKm: e.target.value })}
                      className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
                    />
                  </Field>
                  <Field label={t('admin.shipments.deadline')} error={publishErrors.bidDeadline && t(publishErrors.bidDeadline)}>
                    <input
                      type="datetime-local"
                      value={form.bidDeadline}
                      onChange={(e) => setPublish({ ...form, bidDeadline: e.target.value })}
                      className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
                    />
                  </Field>
                </div>
                <p className="text-xs text-muted">{t('admin.shipments.sanitisedNotice')}</p>
                <div>
                  <Primary busy={busy === 'publish'} submit>
                    {t('admin.shipments.publish')}
                  </Primary>
                </div>
              </form>
            )}

            {data.job && (
              <div className="grid gap-4">
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="rounded-full bg-brand-50 px-3 py-1 font-semibold tabular-nums">{data.job.job_code}</span>
                  <span className="text-muted">
                    {data.job.status === 'open'
                      ? left
                        ? left.days > 0
                          ? t('jobs.closesInDays', { d: left.days, h: left.hours })
                          : t('jobs.closesInHours', { h: left.hours, m: left.minutes })
                        : t('admin.shipments.deadlinePassed')
                      : t(`admin.shipments.jobStatuses.${data.job.status}`)}
                  </span>
                </div>
                <p className="text-sm">“{data.job.goods_summary}”</p>
                <h3 className="font-display text-base font-bold">{t('admin.shipments.bidsTitle', { count: data.bids.length })}</h3>
                {data.bids.length === 0 && <p className="text-sm text-muted">{t('admin.shipments.noBids')}</p>}
                {data.bids.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-line">
                    <table className="w-full min-w-[520px] text-left text-sm">
                      <thead className="bg-canvas text-muted">
                        <tr>
                          <th className="px-3 py-2 font-medium">{t('admin.shipments.driver')}</th>
                          <th className="px-3 py-2 font-medium">{t('admin.shipments.price')}</th>
                          <th className="px-3 py-2 font-medium">{t('admin.drivers.vehicle')}</th>
                          <th className="px-3 py-2 font-medium">{t('admin.shipments.available')}</th>
                          <th className="px-3 py-2" />
                        </tr>
                      </thead>
                      <tbody>
                        {data.bids.map((b) => (
                          <tr key={b.id} className={`border-t border-line align-top ${b.status === 'not_selected' ? 'opacity-50' : ''}`}>
                            <td className="px-3 py-2">
                              <span className="font-semibold">{b.driver.name}</span>
                              <span className="block text-xs text-muted tabular-nums">{b.driver.phone}</span>
                              {b.driver.years != null && (
                                <span className="block text-xs text-muted">{t('admin.shipments.yearsDriving', { n: b.driver.years })}</span>
                              )}
                              {b.note && <span className="mt-1 block text-xs">“{b.note}”</span>}
                              {b.status !== 'submitted' && (
                                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${b.status === 'selected' ? 'bg-brand-600 text-white' : 'bg-brand-50 text-muted'}`}>
                                  {t(`admin.shipments.bidStatuses.${b.status}`)}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-semibold tabular-nums">{formatSantim(b.price_santim)}</td>
                            <td className="px-3 py-2">
                              {b.vehicle ? (
                                <>
                                  {t(`vehicleCategory.${b.vehicle.category}`)}
                                  <span className="block text-xs text-muted">
                                    {b.vehicle.plate} · {b.vehicle.capacity.toLocaleString()} kg
                                  </span>
                                </>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-3 py-2">{day(b.available_from)}</td>
                            <td className="px-3 py-2 text-right">
                              {b.status === 'submitted' && data.job?.status === 'open' ? (
                                confirmBid === b.id ? (
                                  <span className="inline-flex gap-2">
                                    <Primary
                                      busy={busy === 'select'}
                                      onClick={() => run('select', () => supabase.rpc('admin_select_driver', { p_bid_id: b.id }), 'admin.shipments.done.selected')}
                                    >
                                      {t('admin.shipments.confirmSelect')}
                                    </Primary>
                                    <button type="button" onClick={() => setConfirmBid(null)} className="text-sm text-muted">
                                      {t('upload.cancel')}
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmBid(b.id)}
                                    className="rounded-full border border-line px-3 py-1.5 font-semibold hover:bg-brand-50"
                                  >
                                    {t('admin.shipments.select')}
                                  </button>
                                )
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {selected && data.assignment && (
                  <p className="rounded-xl border border-danger/40 bg-danger-100 p-3 text-sm">
                    {t('admin.shipments.assigned', { name: selected.driver.name, price: formatSantim(data.assignment.agreed_driver_price_santim) })}
                  </p>
                )}
              </div>
            )}

            {message && (
              <p role={message.tone === 'error' ? 'alert' : 'status'} className={`mt-4 text-sm ${message.tone === 'error' ? 'text-danger' : ''}`}>
                {message.text}
              </p>
            )}
          </Card>

          {!['submitted', 'under_review', 'bidding_open'].includes(s.status) && (
            <Card title={t('admin.money.title')}>
              <MoneyStep shipmentId={id} status={s.status} reference={s.reference} driverPrice={data.assignment?.agreed_driver_price_santim ?? null} />
            </Card>
          )}

          {['collected', 'in_transit', 'delivery_review', 'delivered', 'settled'].includes(s.status) && (
            <Card title={t('admin.delivery.title')}>
              <DeliveryStep shipmentId={id} status={s.status} recipient={(s.delivery_recipient as string) ?? null} />
            </Card>
          )}

          <Card title={t('admin.shipments.note')}>
            <p className="mb-2 text-xs text-muted">{t('admin.shipments.noteHint')}</p>
            <textarea
              rows={3}
              maxLength={2000}
              value={noteValue}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
            />
            <div className="mt-2">
              <button
                type="button"
                disabled={busy === 'note' || note === null}
                onClick={() =>
                  run('note', () => supabase.rpc('admin_set_shipment_note', { p_shipment_id: id, p_note: noteValue }), 'admin.shipments.done.noteSaved')
                }
                className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:bg-brand-50 disabled:opacity-40"
              >
                {t('admin.shipments.saveNote')}
              </button>
            </div>
          </Card>

          <Card title={t('booking.statusTitle')}>
            <ol className="grid gap-2 text-sm">
              {data.history.map((h, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2 border-t border-line pt-2 first:border-t-0 first:pt-0">
                  <span>
                    <span className="font-semibold">{t(`admin.shipments.statuses.${h.to_status}`)}</span>
                    {h.reason && <span className="text-muted"> · {h.reason}</span>}
                  </span>
                  <span className="text-muted">{moment(h.at)}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </AdminShell>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card animate-rise p-5">
      <h2 className="mb-4 font-display text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Item({ label, value, warn, extra }: { label: string; value: string | null | undefined; warn?: boolean; extra?: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-3 border-t border-line py-2 text-sm first:border-t-0">
      <span className="text-muted">{label}</span>
      <span className={`break-words ${warn ? 'text-danger' : ''}`}>
        {extra}
        {value || (extra ? null : '—')}
      </span>
    </div>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | false; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="text-muted">{label}</span>
      {children}
      {hint && !error && <span className="text-xs text-muted">{hint}</span>}
      {error && <span className="text-xs text-danger">{error}</span>}
    </label>
  );
}

function Primary({ children, onClick, busy, submit }: { children: React.ReactNode; onClick?: () => void; busy?: boolean; submit?: boolean }) {
  return (
    <button
      type={submit ? 'submit' : 'button'}
      onClick={onClick}
      disabled={busy}
      className="rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
    >
      {busy ? '…' : children}
    </button>
  );
}
