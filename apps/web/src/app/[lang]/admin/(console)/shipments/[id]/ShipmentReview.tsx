'use client';

import { fallbackErrorKey, formatSantim, publishJobSchema, timeLeft } from '@freight/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { StatusChip } from '@/components/app/ui';
import { Icon, type IconName } from '@/components/icons';
import { useAdminSession } from '@/lib/admin-session';
import { useNow } from '@/lib/clock';
import { formatDay, formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useStaffPermissions } from '@/lib/staff-permissions';
import { stepFor, waitedFor, waitingFor, type StepKey } from '@/lib/staff-work';
import { createClient } from '@/lib/supabase/client';

import { ConfirmDeliveryForm, Evidence, SettleForm, Tracking, useDelivery } from './delivery';
import { AdvanceForm, MoneySummary, PaymentList, QuoteForm, useMoney, VerifyForm } from './money';
import { inputCls, Item, Items, Labelled, Message, NoPermission, PrimaryButton, Section, SecondaryButton } from './parts';

type Shipment = Record<string, string | number | boolean | null> & {
  id: string;
  reference: string;
  status: string;
  customer_id: string;
  weight_kg: number;
  quantity: number;
  cargo_category: string;
  coords_missing: boolean;
  created_at: string;
  updated_at: string;
  admin_note: string | null;
};
type FileRow = { id: string; kind: 'goods_photo' | 'goods_receipt'; bucket: string; storage_path: string; mime_type: string; url?: string };
type History = { to_status: string; actor_id: string | null; actor_role: string | null; reason: string | null; at: string; actor?: string };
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
    supabase.from('shipment_status_history').select('to_status, actor_id, actor_role, reason, at').eq('shipment_id', id).order('at'),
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

  // Who moved the booking: staff by name, customers and drivers by role.
  const historyRows = (history.data ?? []) as History[];
  const actorIds = [...new Set(historyRows.filter((h) => h.actor_role === 'admin' && h.actor_id).map((h) => h.actor_id as string))];
  const [{ data: customer }, staffPeople] = await Promise.all([
    supabase.from('profiles').select('full_name, phone').eq('id', s.customer_id).single(),
    actorIds.length ? supabase.from('profiles').select('id, full_name').in('id', actorIds) : Promise.resolve({ data: [] }),
  ]);
  const staffNames = new Map(((staffPeople.data ?? []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name ?? '']));
  return {
    shipment: s,
    customer: (customer as Data['customer']) ?? { full_name: null, phone: null },
    files: fileRows,
    history: historyRows.map((h) => ({ ...h, actor: h.actor_id ? staffNames.get(h.actor_id) : undefined })),
    job: (job.data as Job) ?? null,
    bids,
    assignment: (assignment.data as Data['assignment']) ?? null,
    vehicleCategories: (categories.data ?? []).map((c) => c.code as string),
  };
}

/** The stages of a booking as staff follow it (ARCHITECTURE.md §4), each covering one or more statuses. */
const STAGES: { key: string; icon: IconName; statuses: string[] }[] = [
  { key: 'review', icon: 'package', statuses: ['submitted', 'under_review'] },
  { key: 'driver', icon: 'users', statuses: ['bidding_open', 'driver_selected'] },
  { key: 'payment', icon: 'card', statuses: ['quoted', 'awaiting_payment', 'payment_review'] },
  { key: 'advance', icon: 'wallet', statuses: ['paid'] },
  { key: 'road', icon: 'truck', statuses: ['advance_paid', 'collected', 'in_transit'] },
  { key: 'check', icon: 'checkCircle', statuses: ['delivery_review'] },
  { key: 'balance', icon: 'wallet', statuses: ['delivered'] },
  { key: 'settled', icon: 'check', statuses: ['settled'] },
];

const inHours = (hours: number) => {
  const d = new Date(Date.now() + hours * 3_600_000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
};

/**
 * Staff page for one booking, built around what has to happen next: a header with the reference,
 * status, route and dates; the stages of the booking; one "Next step" panel with the single action
 * for the current step (or who it waits for, or why this staff member cannot act); then everything
 * staff need to decide: bids side by side, the money (driver price, fee, customer total, advance,
 * balance), the customer's payment, tracking, delivery evidence, the goods and places, and the
 * history. Actions are the existing RPCs; the database checks permission and step again. Live.
 */
export function ShipmentReview() {
  const { id } = useParams<{ id: string }>();
  const { lang, t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const permissions = useStaffPermissions(ready);
  const now = useNow();
  const [data, setData] = useState<Data | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const reload = useCallback(() => {
    fetchShipment(id).then(
      (next) => {
        setData(next);
        setLoadFailed(false);
      },
      () => setLoadFailed(true),
    );
  }, [id]);
  useEffect(() => {
    if (ready) reload();
  }, [ready, reload]);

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

  const status = data?.shipment.status ?? '';
  const stageAt = STAGES.findIndex((s) => s.statuses.includes(status));
  const moneyOn = ready && !!data && stageAt >= 1 && status !== 'bidding_open';
  const deliveryOn = ready && !!data && stageAt >= 4;
  const money = useMoney(id, moneyOn);
  const delivery = useDelivery(id, deliveryOn);

  if (!data) {
    return (
      <AdminShell title={t('admin.shipments.title')}>
        <BackLink />
        {loadFailed ? <p role="alert" className="mt-6 text-sm text-danger">{t('errors.network')}</p> : <PageSkeleton />}
      </AdminShell>
    );
  }

  const s = data.shipment;
  const bidding = data.job ? { bids: data.bids.filter((b) => b.status === 'submitted').length, closed: !!now && new Date(data.job.bid_deadline).getTime() <= now } : undefined;
  const step = stepFor(s.status, bidding);
  const can = (perm: string) => (permissions ?? []).includes(perm as never);
  const selected = data.bids.find((b) => b.status === 'selected');
  const refresh = () => {
    reload();
    money.reload();
    delivery.reload();
  };

  return (
    <AdminShell
      title={
        <span className="flex flex-wrap items-center gap-3">
          <span className="num">{s.reference}</span>
          <StatusChip status={s.status} live={s.status === 'in_transit'}>
            {t(`admin.shipments.statuses.${s.status}`)}
          </StatusChip>
        </span>
      }
      subtitle={
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink-2">
            <Icon name="route" size={15} className="text-muted" />
            {s.pickup_city as string} → {s.delivery_city as string}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Icon name="clock" size={15} className="text-muted" />
            {t('admin.detail.collection', { date: formatDay(s.preferred_collection_date as string, lang), window: t(`request.windows.${s.preferred_window}`) })}
          </span>
          <span>{t('admin.detail.received', { date: formatMoment(s.created_at, lang) })}</span>
          {data.job && <span className="num rounded-md border border-line px-1.5 py-0.5 text-xs font-semibold text-ink-2">{data.job.job_code}</span>}
        </span>
      }
      crumb={s.reference}
    >
      <BackLink />

      <Stages status={s.status} history={data.history} since={s.updated_at} />

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid min-w-0 content-start gap-6">
          <NextStep
            step={step?.key ?? null}
            status={s.status}
            allowed={!step || permissions === null || can(step.perm)}
            permission={step?.perm}
            waitingSince={s.updated_at}
          >
            {step?.key === 'review' && <StartReview id={id} onDone={refresh} />}
            {step?.key === 'publish' && <PublishForm id={id} shipment={s} categories={data.vehicleCategories} onDone={refresh} />}
            {step?.key === 'choose' && data.job && <Bids job={data.job} bids={data.bids} canSelect onDone={refresh} />}
            {step?.key === 'quote' && data.assignment && <QuoteForm shipmentId={id} status={s.status} driverPrice={data.assignment.agreed_driver_price_santim} finance={money.data?.finance ?? null} onDone={refresh} />}
            {step?.key === 'verify' && (money.data ? <VerifyForm data={money.data} onDone={refresh} /> : <span className="skeleton block h-40" />)}
            {step?.key === 'advance' && (money.data?.finance ? <AdvanceForm shipmentId={id} finance={money.data.finance} onDone={refresh} /> : <span className="skeleton block h-24" />)}
            {step?.key === 'delivery' && <ConfirmDeliveryForm shipmentId={id} data={delivery.data} recipient={(s.delivery_recipient as string) ?? null} onDone={refresh} />}
            {step?.key === 'balance' && (delivery.data && delivery.data.balance != null ? <SettleForm shipmentId={id} balance={delivery.data.balance} onDone={refresh} /> : <span className="skeleton block h-24" />)}
            {!step && s.status === 'bidding_open' && data.job && <JobLine job={data.job} />}
            {!step && s.status === 'quoted' && data.assignment && can('manage_jobs') && (
              <details className="group rounded-lg border border-line">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  {t('admin.money.requote')}
                  <Icon name="chevronDown" size={16} className="text-muted transition-transform group-open:rotate-180" />
                </summary>
                <div className="border-t border-line p-4">
                  <QuoteForm shipmentId={id} status={s.status} driverPrice={data.assignment.agreed_driver_price_santim} finance={money.data?.finance ?? null} onDone={refresh} />
                </div>
              </details>
            )}
            {!step && s.status === 'awaiting_payment' && <p className="text-sm text-ink-2">{t('admin.money.waitingPayment', { reference: s.reference })}</p>}
            {!step && ['collected', 'in_transit'].includes(s.status) && <Tracking data={delivery.data} status={s.status} />}
          </NextStep>

          {data.job && step?.key !== 'choose' && (
            <Section title={t('admin.shipments.bidsTitle', { count: data.bids.length })} icon="users" action={<JobLine job={data.job} compact />}>
              <Bids job={data.job} bids={data.bids} canSelect={false} onDone={refresh} />
            </Section>
          )}

          {moneyOn && (
            <Section title={t('admin.detail.money')} icon="wallet">
              <MoneySummary data={money.data} driverPrice={data.assignment?.agreed_driver_price_santim ?? null} />
            </Section>
          )}

          {moneyOn && money.data && stageAt >= 2 && can('verify_payments') && step?.key !== 'verify' && (
            <Section title={t('admin.detail.payment')} icon="card">
              <PaymentList data={money.data} />
            </Section>
          )}

          {deliveryOn && !['collected', 'in_transit'].includes(s.status) && (
            <Section title={t('admin.detail.tracking')} icon="pin">
              <Tracking data={delivery.data} status={s.status} />
            </Section>
          )}

          {deliveryOn && stageAt >= 5 && step?.key !== 'delivery' && (
            <Section title={t('admin.delivery.evidence')} icon="camera">
              <Evidence data={delivery.data} recipient={(s.delivery_recipient as string) ?? null} />
            </Section>
          )}

          <HistorySection history={data.history} />
        </div>

        <aside className="grid min-w-0 content-start gap-6">
          {selected && (
            <Section title={t('admin.detail.driverVehicle')} icon="truck">
              <Items>
                <Item label={t('admin.shipments.driver')}>
                  <span className="font-semibold">{selected.driver.name}</span>
                  {selected.driver.years != null && <span className="block text-muted">{t('admin.shipments.yearsDriving', { n: selected.driver.years })}</span>}
                </Item>
                <Item label={t('admin.drivers.phone')}>
                  <span className="num">{selected.driver.phone}</span>
                </Item>
                <Item label={t('admin.drivers.vehicle')}>
                  {selected.vehicle ? (
                    <>
                      {t(`vehicleCategory.${selected.vehicle.category}`)}
                      <span className="num block text-muted">
                        {selected.vehicle.plate} · {selected.vehicle.capacity.toLocaleString()} kg
                      </span>
                    </>
                  ) : null}
                </Item>
                <Item label={t('admin.detail.agreedPrice')}>
                  <span className="num font-semibold">{data.assignment ? formatSantim(data.assignment.agreed_driver_price_santim) : formatSantim(selected.price_santim)}</span>
                </Item>
              </Items>
            </Section>
          )}

          <Section title={t('admin.shipments.customer')} icon="user">
            <Items>
              <Item label={t('admin.drivers.name')}>{data.customer.full_name}</Item>
              <Item label={t('admin.drivers.phone')}>
                <span className="num">{data.customer.phone}</span>
              </Item>
            </Items>
          </Section>

          <GoodsSection shipment={s} files={data.files} />

          {(['pickup', 'delivery'] as const).map((kind) => (
            <Section key={kind} title={t(`request.steps.${kind}`)} icon="pin">
              <Items>
                <Item label={t('request.place.city')}>
                  {s[`${kind}_city`] as string}, {t(`region.${s[`${kind}_region`]}`)}
                </Item>
                <Item label={t('request.place.directions')}>{s[`${kind}_directions`] as string}</Item>
                <Item label={t('admin.shipments.coordinates')} warn={s[`${kind}_lat`] == null}>
                  {s[`${kind}_lat`] != null ? (
                    <span className="num">
                      {s[`${kind}_lat`] as number}, {s[`${kind}_lng`] as number}
                    </span>
                  ) : (
                    t('admin.shipments.noCoords')
                  )}
                </Item>
                <Item label={t('request.place.mapsUrl')}>
                  {s[`${kind}_maps_url`] ? (
                    <a href={s[`${kind}_maps_url`] as string} target="_blank" rel="noreferrer noopener" className="break-all font-medium text-brand-600 hover:underline">
                      {s[`${kind}_maps_url`] as string}
                    </a>
                  ) : null}
                </Item>
              </Items>
            </Section>
          ))}

          <Section title={t('request.steps.schedule')} icon="clock">
            <Items>
              <Item label={t('request.schedule.date')}>
                {formatDay(s.preferred_collection_date as string, lang)} · {t(`request.windows.${s.preferred_window}`)}
              </Item>
              <Item label={t('admin.work.inStatus')}>{now ? waitedFor(s.updated_at, now, t) : null}</Item>
            </Items>
          </Section>

          <NoteSection id={id} note={s.admin_note} canEdit={can('review_shipments')} onDone={reload} />
        </aside>
      </div>
    </AdminShell>
  );
}

function BackLink() {
  const { lang, t } = useT();
  return (
    <Link href={`/${lang}/admin/shipments`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-ink">
      <Icon name="arrowLeft" size={15} />
      {t('admin.shipments.title')}
    </Link>
  );
}

function PageSkeleton() {
  return (
    <div className="mt-6 grid gap-6" aria-busy="true">
      <span className="skeleton block h-16" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid content-start gap-6">
          <span className="skeleton block h-56" />
          <span className="skeleton block h-40" />
        </div>
        <div className="grid content-start gap-6">
          <span className="skeleton block h-32" />
          <span className="skeleton block h-48" />
        </div>
      </div>
    </div>
  );
}

/** The booking's stages, done → current → still to come, with when each was reached. */
function Stages({ status, history, since }: { status: string; history: History[]; since: string }) {
  const { lang, t } = useT();
  const at = STAGES.findIndex((s) => s.statuses.includes(status));
  const settled = status === 'settled';
  const reachedAt = (statuses: string[]) => history.find((h) => statuses.includes(h.to_status))?.at;
  return (
    <ol aria-label={t('admin.detail.stagesLabel')} className="card mt-5 grid grid-cols-2 gap-px overflow-hidden bg-line sm:grid-cols-4 xl:grid-cols-8">
      {STAGES.map((stage, i) => {
        const state = settled || i < at ? 'done' : i === at ? 'current' : 'todo';
        const when = state === 'done' ? reachedAt(stage.statuses) : state === 'current' ? since : undefined;
        return (
          <li key={stage.key} aria-current={state === 'current' ? 'step' : undefined} className={`flex items-start gap-2.5 px-3.5 py-3 ${state === 'current' ? 'bg-brand-50' : 'bg-surface'}`}>
            <span
              className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                state === 'done' ? 'bg-primary text-white' : state === 'current' ? 'border-2 border-brand-600 bg-surface text-brand-600' : 'border border-line-strong text-muted'
              }`}
            >
              {state === 'done' ? <Icon name="check" size={13} strokeWidth={3} /> : i + 1}
            </span>
            <span className="min-w-0">
              <span className={`block text-sm leading-tight ${state === 'todo' ? 'text-muted' : 'font-semibold text-ink'}`}>{t(`admin.detail.stages.${stage.key}`)}</span>
              {when && <span className="mt-0.5 block truncate text-xs text-muted" title={formatMoment(when, lang)}>{formatDay(when, lang)}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** One prominent panel: the single staff action for this step, or who the booking waits for. */
function NextStep({
  step,
  status,
  allowed,
  permission,
  waitingSince,
  children,
}: {
  step: StepKey | null;
  status: string;
  allowed: boolean;
  permission?: string;
  waitingSince: string;
  children: ReactNode;
}) {
  const { t } = useT();
  const now = useNow();
  const done = status === 'settled';
  const title = step ? t(`admin.work.steps.${step}`) : t(`admin.work.waiting.${waitingFor(status)}`);
  const body = step ? t(`admin.detail.hint.${step}`) : t(`admin.detail.waitingBody.${waitingFor(status)}`);
  return (
    <section aria-labelledby="next-step" className={`card overflow-hidden ${step ? 'border-brand-600 ring-1 ring-brand-600' : ''}`}>
      <div className={`flex flex-wrap items-start justify-between gap-3 px-5 py-4 sm:px-6 ${step ? 'bg-brand-50' : ''}`}>
        <div className="flex min-w-0 items-start gap-3">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${done ? 'bg-success-100 text-success-ink' : step ? 'bg-primary text-white' : 'bg-wash text-muted'}`}>
            <Icon name={done ? 'checkCircle' : step ? 'arrowRight' : 'hourglass'} size={19} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">{t(step ? 'admin.detail.nextStep' : 'admin.detail.nextStepWaiting')}</p>
            <h2 id="next-step" className="font-display text-lg font-semibold text-ink">
              {title}
            </h2>
            <p className="mt-0.5 text-sm text-ink-2">{body}</p>
          </div>
        </div>
        {!done && now ? <span className="num shrink-0 rounded-md border border-line bg-surface px-2 py-1 text-xs font-semibold text-ink-2">{t('admin.detail.waitingFor', { time: waitedFor(waitingSince, now, t) })}</span> : null}
      </div>
      {step && !allowed && permission ? (
        <div className="border-t border-line px-5 py-4 sm:px-6">
          <NoPermission permission={permission as never} />
        </div>
      ) : (
        <ChildrenOrNothing>{children}</ChildrenOrNothing>
      )}
    </section>
  );
}

function ChildrenOrNothing({ children }: { children: ReactNode }) {
  const list = (Array.isArray(children) ? children : [children]).filter((c) => c !== null && c !== undefined && c !== false);
  if (!list.length) return null;
  return <div className="grid gap-4 border-t border-line px-5 py-5 sm:px-6">{list}</div>;
}

function useAction() {
  const { t } = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const known = ['invalid_transition', 'summary_required', 'deadline_past', 'receipt_required', 'bid_not_available', 'job_not_open', 'driver_not_eligible', 'vehicle_not_eligible', 'too_long'];
  async function run(action: string, call: () => PromiseLike<{ error: { code?: string; hint?: string } | null }>, done: string, onDone: () => void) {
    setBusy(action);
    setMessage(null);
    const { error } = await call();
    setBusy(null);
    if (error) {
      setMessage({
        tone: 'error',
        text: error.code === '42501' ? t('admin.review.errors.notAllowed') : known.includes(error.hint ?? '') ? t(`admin.shipments.errors.${error.hint}`) : t(fallbackErrorKey(error)),
      });
      return;
    }
    setMessage({ tone: 'success', text: t(done) });
    onDone();
  }
  return { busy, message, setMessage, run };
}

function StartReview({ id, onDone }: { id: string; onDone: () => void }) {
  const { t } = useT();
  const { busy, message, run } = useAction();
  return (
    <>
      <Message message={message} />
      <div>
        <PrimaryButton busy={busy === 'start'} onClick={() => run('start', () => createClient().rpc('admin_start_review', { p_shipment_id: id }), 'admin.shipments.done.started', onDone)}>
          {t('admin.shipments.startReview')}
        </PrimaryButton>
      </div>
    </>
  );
}

/** What drivers see: a goods summary in our words (no names, phones or addresses) and the bidding window. */
function PublishForm({ id, shipment, categories, onDone }: { id: string; shipment: Shipment; categories: string[]; onDone: () => void }) {
  const { t } = useT();
  const { busy, message, run } = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState(() => ({
    goodsSummary: `${shipment.quantity} × ${t(`cargo.${shipment.cargo_category}`)}, ${Number(shipment.weight_kg).toLocaleString()} kg`,
    requiredVehicleCategory: '',
    approxDistanceKm: '',
    bidDeadline: inHours(24),
  }));
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = publishJobSchema.safeParse(form);
        if (!parsed.success) {
          setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
          return;
        }
        setErrors({});
        void run(
          'publish',
          () =>
            createClient().rpc('admin_publish_job', {
              p_shipment_id: id,
              p: {
                goods_summary: parsed.data.goodsSummary,
                required_vehicle_category: parsed.data.requiredVehicleCategory,
                approx_distance_km: parsed.data.approxDistanceKm,
                bid_deadline: parsed.data.bidDeadline,
              },
            }),
          'admin.shipments.done.published',
          onDone,
        );
      }}
    >
      <p className="text-sm text-muted">{t('admin.shipments.publishHint')}</p>
      <Labelled label={t('admin.shipments.goodsSummary')} hint={t('admin.shipments.goodsSummaryHint')} error={errors.goodsSummary && t(errors.goodsSummary)}>
        <textarea rows={2} value={form.goodsSummary} onChange={(e) => setForm({ ...form, goodsSummary: e.target.value })} className={inputCls} />
      </Labelled>
      <div className="grid gap-3 sm:grid-cols-3">
        <Labelled label={t('admin.shipments.vehicleType')}>
          <select value={form.requiredVehicleCategory} onChange={(e) => setForm({ ...form, requiredVehicleCategory: e.target.value })} className={inputCls}>
            <option value="">{t('admin.shipments.anyVehicle')}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {t(`vehicleCategory.${c}`)}
              </option>
            ))}
          </select>
        </Labelled>
        <Labelled label={t('admin.shipments.distance')} error={errors.approxDistanceKm && t(errors.approxDistanceKm)}>
          <input inputMode="numeric" value={form.approxDistanceKm} onChange={(e) => setForm({ ...form, approxDistanceKm: e.target.value })} className={`${inputCls} num`} />
        </Labelled>
        <Labelled label={t('admin.shipments.deadline')} error={errors.bidDeadline && t(errors.bidDeadline)}>
          <input type="datetime-local" value={form.bidDeadline} onChange={(e) => setForm({ ...form, bidDeadline: e.target.value })} className={inputCls} />
        </Labelled>
      </div>
      <p className="flex items-start gap-2 text-xs text-muted">
        <Icon name="shield" size={14} className="mt-px shrink-0" />
        {t('admin.shipments.sanitisedNotice')}
      </p>
      <Message message={message} />
      <div>
        <PrimaryButton busy={busy === 'publish'} submit>
          {t('admin.shipments.publish')}
        </PrimaryButton>
      </div>
    </form>
  );
}

/** The job's code, summary for drivers and its bidding window. */
function JobLine({ job, compact = false }: { job: Job; compact?: boolean }) {
  const { lang, t } = useT();
  const now = useNow();
  const left = now ? timeLeft(job.bid_deadline, now) : null;
  const window =
    job.status === 'open'
      ? left
        ? left.days > 0
          ? t('jobs.closesInDays', { d: left.days, h: left.hours })
          : t('jobs.closesInHours', { h: left.hours, m: left.minutes })
        : t('admin.shipments.deadlinePassed')
      : t(`admin.shipments.jobStatuses.${job.status}`);
  if (compact) return <span className="text-xs font-medium text-muted">{window}</span>;
  return (
    <div className="grid gap-1.5 text-sm">
      <p className="flex flex-wrap items-center gap-2">
        <span className="num rounded-md border border-line px-1.5 py-0.5 text-xs font-semibold text-ink-2">{job.job_code}</span>
        <span className="font-medium text-ink-2">{window}</span>
        <span className="text-muted">· {t('admin.detail.closes', { at: formatMoment(job.bid_deadline, lang) })}</span>
      </p>
      <p className="text-muted">“{job.goods_summary}”</p>
    </div>
  );
}

/**
 * The bids side by side, cheapest first, with how far each is above the lowest. While choosing, each
 * open bid has Select (and a confirm), which calls admin_select_driver.
 */
function Bids({ job, bids, canSelect, onDone }: { job: Job; bids: Bid[]; canSelect: boolean; onDone: () => void }) {
  const { lang, t } = useT();
  const { busy, message, run } = useAction();
  const [confirm, setConfirm] = useState<string | null>(null);
  const open = bids.filter((b) => b.status === 'submitted');
  const lowest = open.length ? Math.min(...open.map((b) => b.price_santim)) : null;
  return (
    <div className="grid gap-4">
      {canSelect && <JobLine job={job} />}
      {bids.length === 0 ? (
        <p className="text-sm text-muted">{t('admin.shipments.noBids')}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="data-table w-full min-w-[640px] text-left text-sm">
            <thead className="bg-wash">
              <tr>
                <th className="px-3.5 py-2.5">{t('admin.shipments.driver')}</th>
                <th className="px-3.5 py-2.5">{t('admin.drivers.vehicle')}</th>
                <th className="px-3.5 py-2.5">{t('admin.shipments.available')}</th>
                <th className="px-3.5 py-2.5 text-right">{t('admin.shipments.price')}</th>
                <th className="px-3.5 py-2.5">
                  <span className="sr-only">{t('admin.shipments.select')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {bids.map((b) => (
                <tr key={b.id} className={`align-top ${b.status === 'not_selected' ? 'text-muted' : ''} ${b.status === 'selected' ? 'bg-success-100/60' : ''}`}>
                  <td className="px-3.5 py-3">
                    <span className="font-semibold text-ink">{b.driver.name}</span>
                    {b.driver.years != null && <span className="block text-xs text-muted">{t('admin.shipments.yearsDriving', { n: b.driver.years })}</span>}
                    {b.driver.phone && <span className="num block text-xs text-muted">{b.driver.phone}</span>}
                    {b.note && <span className="mt-1 block text-xs text-ink-2">“{b.note}”</span>}
                  </td>
                  <td className="px-3.5 py-3">
                    {b.vehicle ? (
                      <>
                        {t(`vehicleCategory.${b.vehicle.category}`)}
                        <span className="num block text-xs text-muted">
                          {b.vehicle.plate} · {b.vehicle.capacity.toLocaleString()} kg
                        </span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-3.5 py-3 whitespace-nowrap">{formatDay(b.available_from, lang)}</td>
                  <td className="px-3.5 py-3 text-right">
                    <span className="num block font-semibold text-ink">{formatSantim(b.price_santim)}</span>
                    {b.status === 'submitted' && lowest !== null &&
                      (b.price_santim === lowest ? (
                        <span className="mt-1 inline-block rounded-md bg-success-100 px-1.5 py-0.5 text-[11px] font-semibold text-success-ink">{t('admin.detail.lowest')}</span>
                      ) : (
                        <span className="num mt-1 block text-xs text-muted">{t('admin.detail.aboveLowest', { amount: formatSantim(b.price_santim - lowest) })}</span>
                      ))}
                  </td>
                  <td className="px-3.5 py-3 text-right">
                    {b.status !== 'submitted' ? (
                      <StatusChip status={b.status}>{t(`admin.shipments.bidStatuses.${b.status}`)}</StatusChip>
                    ) : canSelect && job.status === 'open' ? (
                      confirm === b.id ? (
                        <span className="inline-flex flex-wrap justify-end gap-2">
                          <PrimaryButton busy={busy === 'select'} onClick={() => run('select', () => createClient().rpc('admin_select_driver', { p_bid_id: b.id }), 'admin.shipments.done.selected', onDone)}>
                            {t('admin.shipments.confirmSelect')}
                          </PrimaryButton>
                          <SecondaryButton onClick={() => setConfirm(null)}>{t('upload.cancel')}</SecondaryButton>
                        </span>
                      ) : (
                        <SecondaryButton onClick={() => setConfirm(b.id)}>{t('admin.shipments.select')}</SecondaryButton>
                      )
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Message message={message} />
    </div>
  );
}

function GoodsSection({ shipment: s, files }: { shipment: Shipment; files: FileRow[] }) {
  const { t } = useT();
  const photos = files.filter((f) => f.kind === 'goods_photo');
  const receipts = files.filter((f) => f.kind === 'goods_receipt');
  return (
    <Section title={t('admin.shipments.goods')} icon="package">
      <Items>
        <Item label={t('admin.shipments.description')}>{s.goods_description as string}</Item>
        <Item label={t('request.goods.category')}>{t(`cargo.${s.cargo_category}`)}</Item>
        <Item label={t('request.goods.weight')}>
          <span className="num">{Number(s.weight_kg).toLocaleString()} kg</span>
        </Item>
        <Item label={t('request.goods.quantity')}>
          <span className="num">{String(s.quantity)}</span>
        </Item>
        <Item label={t('admin.shipments.size')}>{s.length_cm ? `${s.length_cm} × ${s.width_cm} × ${s.height_cm} cm` : null}</Item>
        <Item label={t('request.schedule.handling')}>{s.handling_notes as string}</Item>
        <Item label={t('request.receipt')} warn={!receipts.length}>
          {receipts.length
            ? receipts.map((r, i) =>
                r.url ? (
                  <a key={r.id} href={r.url} target="_blank" rel="noreferrer noopener" className="mr-3 inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
                    <Icon name="file" size={14} />
                    {t('admin.shipments.openReceipt', { n: i + 1 })}
                  </a>
                ) : null,
              )
            : t('admin.shipments.noReceipt')}
        </Item>
      </Items>
      {photos.length > 0 && (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {photos.map((p) =>
            p.url ? (
              <a key={p.id} href={p.url} target="_blank" rel="noreferrer noopener" className="block overflow-hidden rounded-lg border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived private link */}
                <img src={p.url} alt={t('request.photo')} className="aspect-square w-full object-cover" />
              </a>
            ) : null,
          )}
        </div>
      )}
    </Section>
  );
}

/** Every status change: what, who (staff by name, customers and drivers by role), when and why. */
function HistorySection({ history }: { history: History[] }) {
  const { lang, t } = useT();
  return (
    <Section title={t('admin.detail.history')} icon="activity">
      <ol className="relative grid gap-0">
        {[...history].reverse().map((h, i, all) => (
          <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
            {i < all.length - 1 && <span aria-hidden className="absolute left-[5px] top-4 h-full w-px bg-line" />}
            <span aria-hidden className={`relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ${i === 0 ? 'bg-primary' : 'border-2 border-line-strong bg-surface'}`} />
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-semibold text-ink">{t(`admin.shipments.statuses.${h.to_status}`)}</span>
              <span className="block text-muted">
                {formatMoment(h.at, lang)} · {h.actor || (h.actor_role ? t(`role.${h.actor_role}`) : '—')}
              </span>
              {h.reason && <span className="mt-0.5 block text-ink-2">“{h.reason}”</span>}
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/** A note for staff only (a separate, staff-only table: never shown to the customer or driver). */
function NoteSection({ id, note, canEdit, onDone }: { id: string; note: string | null; canEdit: boolean; onDone: () => void }) {
  const { t } = useT();
  const [text, setText] = useState<string | null>(null);
  const { busy, message, run } = useAction();
  const value = text ?? note ?? '';
  return (
    <Section title={t('admin.shipments.note')} icon="message">
      <p className="mb-2 text-xs text-muted">{t('admin.shipments.noteHint')}</p>
      <textarea rows={3} maxLength={2000} value={value} readOnly={!canEdit} onChange={(e) => setText(e.target.value)} className={inputCls} />
      <div className="mt-3 grid gap-3">
        <Message message={message} />
        {canEdit && (
          <div>
            <SecondaryButton
              busy={busy === 'note'}
              disabled={text === null}
              onClick={() =>
                run('note', () => createClient().rpc('admin_set_shipment_note', { p_shipment_id: id, p_note: value }), 'admin.shipments.done.noteSaved', () => {
                  setText(null);
                  onDone();
                })
              }
            >
              {t('admin.shipments.saveNote')}
            </SecondaryButton>
          </div>
        )}
      </div>
    </Section>
  );
}
