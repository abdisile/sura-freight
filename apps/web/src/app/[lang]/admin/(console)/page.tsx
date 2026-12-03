'use client';

import { formatSantim } from '@freight/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { Card, CountUp, Loading, StatCard, Trend } from '@/components/app/ui';
import { Icon, type IconName } from '@/components/icons';
import { useAdminSession } from '@/lib/admin-session';
import { useNow } from '@/lib/clock';
import { formatDay, formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useStaffPermissions } from '@/lib/staff-permissions';
import { loadDriverQueues, loadWorkSnapshot, QUEUE_ICON, QUEUE_ORDER, queueHref, shipmentQueues, waitedFor, type Queue } from '@/lib/staff-work';
import { createClient } from '@/lib/supabase/client';

const DAY = 86_400_000;
const WEEKS = 8;
/** A wait longer than this is shown in amber. */
const LONG_WAIT_MS = DAY;

type Analytics = {
  weeks: { start: Date; count: number }[];
  bookingsThisWeek: number;
  bookingsLastWeek: number;
  approvedDrivers: number;
  approvalsThisWeek: number;
  approvalsLastWeek: number;
  paymentsWaiting: number;
  feesThisMonth: number;
  feesLastMonth: number;
  deliveredThisMonth: number;
  deliveredLastMonth: number;
  stages: Record<Stage, number>;
  activity: { id: number; at: string; action: string; entity: string; reference: string | null }[];
};

type Stage = 'received' | 'finding' | 'quote' | 'paid' | 'moving' | 'delivered';
const STAGE_OF: Record<string, Stage> = {
  submitted: 'received',
  under_review: 'received',
  bidding_open: 'finding',
  driver_selected: 'finding',
  quoted: 'quote',
  awaiting_payment: 'quote',
  payment_review: 'quote',
  paid: 'paid',
  advance_paid: 'paid',
  collected: 'moving',
  in_transit: 'moving',
  delivery_review: 'moving',
  delivered: 'delivered',
  settled: 'delivered',
};
const STAGES: { key: Stage; icon: IconName }[] = [
  { key: 'received', icon: 'package' },
  { key: 'finding', icon: 'users' },
  { key: 'quote', icon: 'card' },
  { key: 'paid', icon: 'wallet' },
  { key: 'moving', icon: 'truck' },
  { key: 'delivered', icon: 'checkCircle' },
];

/** Monday 00:00 (local) of the week containing `d`. */
function weekStart(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/** Real numbers only: everything below is counted from rows staff may read (row security). */
async function loadAnalytics(): Promise<Analytics> {
  const supabase = createClient();
  const now = new Date();
  const thisWeek = weekStart(now);
  const firstWeek = new Date(thisWeek.getTime() - (WEEKS - 1) * 7 * DAY);
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const head = { count: 'exact' as const, head: true };

  const [recent, all, approved, approvals, waiting, paidEvents, deliveredEvents, activity] = await Promise.all([
    supabase.from('shipments').select('created_at').gte('created_at', new Date(firstWeek.getTime() - 7 * DAY).toISOString()).limit(10000),
    supabase.from('shipments').select('status').limit(10000),
    supabase.from('driver_profiles').select('user_id', head).eq('approval_status', 'approved'),
    supabase.from('driver_profiles').select('reviewed_at').eq('approval_status', 'approved').gte('reviewed_at', new Date(thisWeek.getTime() - 7 * DAY).toISOString()),
    supabase.from('shipments').select('id', head).eq('status', 'payment_review'),
    supabase.from('shipment_status_history').select('shipment_id, at').eq('to_status', 'paid').gte('at', lastMonth.toISOString()).limit(10000),
    supabase.from('shipment_status_history').select('at').eq('to_status', 'delivered').gte('at', lastMonth.toISOString()).limit(10000),
    supabase.from('audit_log').select('id, at, action, entity, details').order('at', { ascending: false }).limit(6),
  ]);
  const failure = [recent, all, approved, approvals, waiting, paidEvents, deliveredEvents, activity].find((r) => r.error);
  if (failure?.error) throw failure.error;

  const created = (recent.data ?? []).map((r) => new Date(r.created_at as string));
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const start = new Date(firstWeek.getTime() + i * 7 * DAY);
    const end = new Date(start.getTime() + 7 * DAY);
    return { start, count: created.filter((d) => d >= start && d < end).length };
  });
  const lastWeekStart = new Date(thisWeek.getTime() - 7 * DAY);
  const inRange = (d: Date, from: Date, to: Date) => d >= from && d < to;

  // Fees on bookings whose payment was verified this month / last month.
  const paid = (paidEvents.data ?? []) as { shipment_id: string; at: string }[];
  const ids = [...new Set(paid.map((p) => p.shipment_id))];
  const fees = new Map<string, number>();
  if (ids.length) {
    const { data } = await supabase.from('booking_finance').select('shipment_id, business_fee_santim').in('shipment_id', ids);
    for (const f of data ?? []) fees.set(f.shipment_id as string, Number(f.business_fee_santim ?? 0));
  }
  const feeSum = (from: Date, to: Date) => paid.filter((p) => inRange(new Date(p.at), from, to)).reduce((sum, p) => sum + (fees.get(p.shipment_id) ?? 0), 0);
  const far = new Date(now.getTime() + DAY);

  const stages: Record<Stage, number> = { received: 0, finding: 0, quote: 0, paid: 0, moving: 0, delivered: 0 };
  for (const row of all.data ?? []) {
    const stage = STAGE_OF[row.status as string];
    if (stage) stages[stage] += 1;
  }
  const deliveredAt = (deliveredEvents.data ?? []).map((r) => new Date(r.at as string));
  const reviewed = (approvals.data ?? []).map((r) => new Date(r.reviewed_at as string));

  return {
    weeks,
    bookingsThisWeek: created.filter((d) => d >= thisWeek).length,
    bookingsLastWeek: created.filter((d) => inRange(d, lastWeekStart, thisWeek)).length,
    approvedDrivers: approved.count ?? 0,
    approvalsThisWeek: reviewed.filter((d) => d >= thisWeek).length,
    approvalsLastWeek: reviewed.filter((d) => inRange(d, lastWeekStart, thisWeek)).length,
    paymentsWaiting: waiting.count ?? 0,
    feesThisMonth: feeSum(thisMonth, far),
    feesLastMonth: feeSum(lastMonth, thisMonth),
    deliveredThisMonth: deliveredAt.filter((d) => d >= thisMonth).length,
    deliveredLastMonth: deliveredAt.filter((d) => inRange(d, lastMonth, thisMonth)).length,
    stages,
    activity: (activity.data ?? []).map((a) => ({
      id: a.id as number,
      at: a.at as string,
      action: a.action as string,
      entity: a.entity as string,
      reference: ((a.details as Record<string, unknown> | null)?.reference as string | undefined) ?? null,
    })),
  };
}

/**
 * Staff overview. First, what needs this staff member now: the work queues they have permission
 * for, most urgent first, with how many items wait and for how long, each opening the filtered
 * list. Then real numbers with trends, bookings per week, where bookings are, and recent activity.
 * Updates live.
 */
export default function AdminDashboardPage() {
  const { lang, t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const permissions = useStaffPermissions(ready);
  const [data, setData] = useState<Analytics | null>(null);
  const [failed, setFailed] = useState(false);
  const [queues, setQueues] = useState<Queue[] | null>(null);

  const load = useCallback(() => {
    loadAnalytics().then(
      (next) => {
        setData(next);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, []);
  const loadWork = useCallback(() => {
    if (!permissions) return;
    Promise.all([loadWorkSnapshot(), permissions.includes('verify_documents') ? loadDriverQueues() : Promise.resolve([])]).then(
      ([snapshot, driverQueues]) => setQueues([...shipmentQueues(snapshot, permissions), ...driverQueues]),
      () => setFailed(true),
    );
  }, [permissions]);
  useEffect(() => {
    if (ready) load();
  }, [ready, load]);
  useEffect(() => {
    if (ready) loadWork();
  }, [ready, loadWork]);
  useLiveRefresh(ready ? [{ table: 'driver_profiles' }, { table: 'shipments' }, { table: 'payments' }] : null, load);
  useLiveRefresh(ready ? [{ table: 'shipments' }, { table: 'bids' }, { table: 'job_posts' }, { table: 'driver_profiles' }, { table: 'driver_documents' }] : null, loadWork);

  const name = ready ? session.name.split(' ')[0] : '';
  const max = Math.max(0, ...(data?.weeks.map((w) => w.count) ?? [0]));
  const top = Math.max(4, max);
  const stageTotal = data ? Object.values(data.stages).reduce((a, b) => a + b, 0) : 0;
  const v = (n: number | undefined) => (data ? (n ?? 0) : null);
  const weekLabel = (d: Date) => formatDay(d.toISOString(), lang).replace(/\s\d{4}$/, '');
  const total = data ? data.weeks.reduce((a, w) => a + w.count, 0) : null;
  const entityLabel = (entity: string) => {
    const label = t(`admin.activity.entities.${entity}`);
    return label.startsWith('admin.activity.') ? entity : label;
  };

  return (
    <AdminShell title={t('admin.welcome', { name })} subtitle={t('admin.analytics.subtitle')}>
      {failed && (
        <p role="alert" className="mb-4 rounded-xl border border-danger/40 bg-danger-100 px-4 py-3 text-sm font-medium text-danger">
          {t('errors.network')}
        </p>
      )}

      <WorkNow queues={queues} />

      {/* Key numbers, each with the change against the previous week or month (real data only). */}
      <section aria-label={t('web.home.summary')} className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-6">
        <StatCard
          icon="package"
          label={t('admin.analytics.kpi.bookings')}
          value={v(data?.bookingsThisWeek)}
          trend={data && <Trend current={data.bookingsThisWeek} previous={data.bookingsLastWeek} suffix={t('admin.analytics.vsLastWeek')} />}
          href={`/${lang}/admin/shipments`}
          className="lg:col-span-2"
        />
        <StatCard
          icon="truck"
          label={t('admin.analytics.kpi.drivers')}
          value={v(data?.approvedDrivers)}
          trend={data && <Trend current={data.approvalsThisWeek} previous={data.approvalsLastWeek} suffix={t('admin.analytics.vsLastWeek')} />}
          href={`/${lang}/admin/drivers?filter=approved`}
          className="lg:col-span-2"
        />
        <StatCard icon="card" tone="sun" label={t('admin.analytics.kpi.payments')} value={v(data?.paymentsWaiting)} href={`/${lang}/admin/shipments?step=verify`} className="lg:col-span-2" />
        <StatCard
          icon="checkCircle"
          tone="success"
          label={t('admin.analytics.kpi.deliveries')}
          value={v(data?.deliveredThisMonth)}
          trend={data && <Trend current={data.deliveredThisMonth} previous={data.deliveredLastMonth} suffix={t('admin.analytics.vsLastMonth')} />}
          className="lg:col-span-3"
        />
        <StatCard
          icon="wallet"
          tone="ink"
          label={t('admin.analytics.kpi.fees')}
          value={v(data?.feesThisMonth)}
          format={(n) => formatSantim(n)}
          trend={data && <Trend current={data.feesThisMonth} previous={data.feesLastMonth} suffix={t('admin.analytics.vsLastMonth')} format={(n) => formatSantim(n)} />}
          className="col-span-2 lg:col-span-3"
        />
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* Bookings per week: one series, one colour; each bar carries its number, and a table for screen readers. */}
        <Card
          title={
            <span className="block">
              {t('admin.analytics.chart.title')}
              <span className="block font-sans text-sm font-normal text-muted">{t('admin.analytics.chart.subtitle')}</span>
            </span>
          }
          action={
            total !== null && (
              <span className="shrink-0 rounded-md bg-brand-50 px-2.5 py-1 text-sm font-semibold text-brand-700">
                <span className="num">
                  <CountUp value={total} />
                </span>{' '}
                {t('admin.analytics.chart.total')}
              </span>
            )
          }
        >
          <div className="flex h-56 items-end gap-2 border-b border-line sm:gap-4" aria-hidden>
            {(data?.weeks ?? Array.from({ length: WEEKS }, () => null)).map((w, i) => (
              <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                {w ? (
                  <>
                    <span className="num mb-1 text-xs font-semibold text-ink-2">{w.count}</span>
                    <div
                      className={`w-full max-w-10 origin-bottom animate-grow rounded-t-[3px] ${i === WEEKS - 1 ? 'bg-primary' : 'bg-brand-200'}`}
                      style={{ height: w.count ? `calc(${(w.count / top) * 100}% - 1.25rem)` : '2px', animationDelay: `${i * 40}ms` }}
                    />
                  </>
                ) : (
                  <div className="skeleton h-1/3 w-full max-w-10 rounded-t-[3px] rounded-b-none" />
                )}
              </div>
            ))}
          </div>
          <div className="-mt-1 flex gap-2 sm:gap-4" aria-hidden>
            {(data?.weeks ?? Array.from({ length: WEEKS }, () => null)).map((w, i) => (
              <span key={i} className="min-w-0 flex-1 truncate text-center text-[10px] font-medium text-muted sm:text-xs">
                {w ? weekLabel(w.start) : ''}
              </span>
            ))}
          </div>
          {data && (
            <table className="sr-only">
              <caption>{t('admin.analytics.chart.title')}</caption>
              <tbody>
                {data.weeks.map((w) => (
                  <tr key={w.start.toISOString()}>
                    <th scope="row">{formatDay(w.start.toISOString(), lang)}</th>
                    <td>{w.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        {/* Where the bookings are now (every booking staff may read, by stage). */}
        <Card title={t('admin.analytics.funnel.title')}>
          <ul className="grid gap-3.5">
            {STAGES.map((s) => {
              const n = data?.stages[s.key] ?? 0;
              const share = stageTotal ? Math.round((n / stageTotal) * 100) : 0;
              return (
                <li key={s.key}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2.5 font-medium text-ink-2">
                      <Icon name={s.icon} size={16} className="text-muted" />
                      {t(`admin.analytics.funnel.${s.key}`)}
                    </span>
                    <span className="flex items-baseline gap-2">
                      <span className="num font-semibold text-ink">{data ? n : '—'}</span>
                      {data && <span className="num w-9 text-right text-xs text-muted">{share}%</span>}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${share}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <Card
        className="mt-5"
        title={t('admin.analytics.activity')}
        action={
          <Link href={`/${lang}/admin/activity`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
            {t('admin.analytics.viewAll')}
            <Icon name="arrowRight" size={15} />
          </Link>
        }
      >
        {!data && <Loading rows={3} />}
        {data && data.activity.length === 0 && <p className="text-sm text-muted">{t('admin.activity.empty')}</p>}
        <ol className="grid divide-y divide-line">
          {(data?.activity ?? []).map((a) => (
            <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5 first:pt-0 last:pb-0">
              <span className="min-w-0 truncate font-mono text-xs text-ink">{a.action}</span>
              <span className="text-xs text-muted">
                {a.reference ?? entityLabel(a.entity)} · {formatMoment(a.at, lang)}
              </span>
            </li>
          ))}
        </ol>
      </Card>

      <p className="mt-8 text-xs text-muted">
        <Link href={`/${lang}`} className="link-underline">
          {t('app.name')}
        </Link>{' '}
        · {t('welcome.devNotice')}
      </p>
    </AdminShell>
  );
}

/**
 * "What needs you now": the queues this staff member can act on, most urgent first; each shows how
 * many items wait and for how long the oldest has waited, and opens the list filtered to that step.
 * Queues without work move to one quiet line at the end.
 */
function WorkNow({ queues }: { queues: Queue[] | null }) {
  const { lang, t } = useT();
  const now = useNow();
  const order = (q: Queue) => QUEUE_ORDER.indexOf(q.key);
  const busy = (queues ?? []).filter((q) => q.count > 0).sort((a, b) => order(a) - order(b));
  const clear = (queues ?? []).filter((q) => q.count === 0).sort((a, b) => order(a) - order(b));
  const waiting = busy.reduce((sum, q) => sum + q.count, 0);

  return (
    <section aria-labelledby="work-now" className="card mt-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div>
          <h2 id="work-now" className="font-display text-lg font-semibold text-ink">
            {t('admin.work.title')}
          </h2>
          <p className="text-sm text-muted">{t('admin.work.subtitle')}</p>
        </div>
        {queues && waiting > 0 && <span className="num rounded-md bg-sun-100 px-2.5 py-1 text-sm font-semibold text-sun-ink">{t('admin.work.total', { count: waiting })}</span>}
      </div>

      {!queues && (
        <div className="grid gap-2 p-5" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="skeleton block h-14" />
          ))}
        </div>
      )}

      {queues && busy.length === 0 && (
        <div className="flex items-center gap-3 px-5 py-6 sm:px-6">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-success-100 text-success-ink">
            <Icon name="check" size={18} strokeWidth={2.5} />
          </span>
          <p className="font-medium text-ink-2">{t('admin.work.allClear')}</p>
        </div>
      )}

      {busy.length > 0 && (
        <ol className="divide-y divide-line">
          {busy.map((q, i) => {
            const long = q.oldest && now ? now - new Date(q.oldest).getTime() > LONG_WAIT_MS : false;
            return (
              <li key={q.key}>
                <Link href={queueHref(lang, q.key)} className="group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-hover sm:px-6">
                  <span className="num w-5 shrink-0 text-sm font-semibold text-muted">{i + 1}</span>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
                    <Icon name={QUEUE_ICON[q.key]} size={19} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">{t(`admin.work.queue.${q.key}`)}</span>
                    {q.oldest && now ? (
                      <span className={`block text-sm ${long ? 'font-medium text-sun-ink' : 'text-muted'}`}>{t('admin.work.oldest', { time: waitedFor(q.oldest, now, t) })}</span>
                    ) : null}
                  </span>
                  <span className="num text-2xl font-bold text-ink">{q.count}</span>
                  <span className="hidden items-center gap-1 text-sm font-semibold text-brand-600 sm:inline-flex">
                    {t('admin.work.open')}
                    <Icon name="chevronRight" size={16} className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}

      {clear.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line bg-wash px-5 py-3 text-sm text-muted sm:px-6">
          <Icon name="checkCircle" size={15} className="text-success" />
          <span className="font-medium">{t('admin.work.clearLabel')}</span>
          {clear.map((q) => t(`admin.work.queue.${q.key}`)).join(' · ')}
        </p>
      )}
    </section>
  );
}
