'use client';

import { formatSantim } from '@freight/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { Card, CountUp, Loading, StatCard, Trend } from '@/components/app/ui';
import { Icon, type IconName } from '@/components/icons';
import { useAdminSession } from '@/lib/admin-session';
import { formatDay, formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';

const DAY = 86_400_000;
const WEEKS = 8;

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
  queues: { drivers: number; shipments: number; bidding: number; payments: number };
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

  const [recent, all, approved, approvals, waiting, paidEvents, deliveredEvents, qDrivers, qShipments, qBidding, activity] = await Promise.all([
    supabase.from('shipments').select('created_at').gte('created_at', new Date(firstWeek.getTime() - 7 * DAY).toISOString()).limit(10000),
    supabase.from('shipments').select('status').limit(10000),
    supabase.from('driver_profiles').select('user_id', head).eq('approval_status', 'approved'),
    supabase.from('driver_profiles').select('reviewed_at').eq('approval_status', 'approved').gte('reviewed_at', new Date(thisWeek.getTime() - 7 * DAY).toISOString()),
    supabase.from('shipments').select('id', head).eq('status', 'payment_review'),
    supabase.from('shipment_status_history').select('shipment_id, at').eq('to_status', 'paid').gte('at', lastMonth.toISOString()).limit(10000),
    supabase.from('shipment_status_history').select('at').eq('to_status', 'delivered').gte('at', lastMonth.toISOString()).limit(10000),
    supabase.from('driver_profiles').select('user_id', head).eq('approval_status', 'pending'),
    supabase.from('shipments').select('id', head).eq('status', 'submitted'),
    supabase.from('shipments').select('id', head).eq('status', 'bidding_open'),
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
    queues: { drivers: qDrivers.count ?? 0, shipments: qShipments.count ?? 0, bidding: qBidding.count ?? 0, payments: waiting.count ?? 0 },
    activity: (activity.data ?? []).map((a) => ({
      id: a.id as number,
      at: a.at as string,
      action: a.action as string,
      entity: a.entity as string,
      reference: ((a.details as Record<string, unknown> | null)?.reference as string | undefined) ?? null,
    })),
  };
}

/** Staff dashboard: real numbers, trends against the previous period, queues and activity. Updates live. */
export default function AdminDashboardPage() {
  const { lang, t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const [data, setData] = useState<Analytics | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    loadAnalytics().then(
      (next) => {
        setData(next);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    if (ready) load();
  }, [ready, load]);
  useLiveRefresh(ready ? [{ table: 'driver_profiles' }, { table: 'shipments' }, { table: 'payments' }] : null, load);

  const name = ready ? session.name.split(' ')[0] : '';
  const max = Math.max(0, ...(data?.weeks.map((w) => w.count) ?? [0]));
  // A round top for the scale: 0, half and the top, so the gridlines carry whole numbers.
  const top = max <= 4 ? 4 : Math.ceil(max / 4) * 4;
  const stageTotal = data ? Object.values(data.stages).reduce((a, b) => a + b, 0) : 0;
  const v = (n: number | undefined) => (data ? (n ?? 0) : null);
  const weekLabel = (d: Date) => formatDay(d.toISOString(), lang).replace(/\s\d{4}$/, '');
  const total = data ? data.weeks.reduce((a, w) => a + w.count, 0) : null;

  return (
    <AdminShell active="dashboard" title={t('admin.welcome', { name })} subtitle={t('admin.analytics.subtitle')} path="">
      {failed && (
        <p role="alert" className="mb-4 rounded-xl border border-danger/40 bg-danger-100 px-4 py-3 text-sm font-medium text-danger">
          {t('errors.network')}
        </p>
      )}

      {/* Key numbers, each with the change against the previous week or month (real data only). */}
      <section aria-label={t('web.home.summary')} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-6">
        <StatCard
          icon="package"
          label={t('admin.analytics.kpi.bookings')}
          value={v(data?.bookingsThisWeek)}
          trend={data && <Trend current={data.bookingsThisWeek} previous={data.bookingsLastWeek} suffix={t('admin.analytics.vsLastWeek')} />}
          href={`/${lang}/admin/shipments?status=all`}
          className="lg:col-span-2"
        />
        <StatCard
          icon="truck"
          tone="aqua"
          label={t('admin.analytics.kpi.drivers')}
          value={v(data?.approvedDrivers)}
          trend={data && <Trend current={data.approvalsThisWeek} previous={data.approvalsLastWeek} suffix={t('admin.analytics.vsLastWeek')} />}
          href={`/${lang}/admin/drivers`}
          delay={60}
          className="lg:col-span-2"
        />
        <StatCard icon="card" tone="sun" label={t('admin.analytics.kpi.payments')} value={v(data?.paymentsWaiting)} href={`/${lang}/admin/payments`} delay={120} className="lg:col-span-2" />
        <StatCard
          icon="checkCircle"
          tone="ink"
          label={t('admin.analytics.kpi.deliveries')}
          value={v(data?.deliveredThisMonth)}
          trend={data && <Trend current={data.deliveredThisMonth} previous={data.deliveredLastMonth} suffix={t('admin.analytics.vsLastMonth')} />}
          delay={180}
          className="lg:col-span-3"
        />
        <StatCard
          icon="wallet"
          tone="success"
          label={t('admin.analytics.kpi.fees')}
          value={v(data?.feesThisMonth)}
          format={(n) => formatSantim(n)}
          trend={data && <Trend current={data.feesThisMonth} previous={data.feesLastMonth} suffix={t('admin.analytics.vsLastMonth')} format={(n) => formatSantim(n)} />}
          delay={240}
          className="col-span-2 lg:col-span-3"
        />
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {/* Bookings per week: one series, one colour; the number shows on hover and in a table for screen readers. */}
        <Card
          title={
            <span className="block">
              {t('admin.analytics.chart.title')}
              <span className="block font-sans text-sm font-normal text-muted">{t('admin.analytics.chart.subtitle')}</span>
            </span>
          }
          action={
            total !== null && (
              <span className="shrink-0 rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">
                <span className="num">
                  <CountUp value={total} />
                </span>{' '}
                {t('admin.analytics.chart.total')}
              </span>
            )
          }
        >
          <div className="relative h-60" aria-hidden>
            <div className="absolute inset-x-0 bottom-7 top-2 flex flex-col justify-between">
              {[top, top / 2, 0].map((tick) => (
                <div key={tick} className="flex items-center gap-2">
                  <span className="num w-6 text-right text-[11px] text-muted">{data ? tick : ''}</span>
                  <span className={`h-px flex-1 ${tick === 0 ? 'bg-line' : 'border-t border-dashed border-line'}`} />
                </div>
              ))}
            </div>
            <div className="absolute inset-0 left-8 flex items-end gap-2 sm:gap-4">
              {(data?.weeks ?? Array.from({ length: WEEKS }, () => null)).map((w, i) => (
                <div key={i} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                  <div className="relative flex h-[calc(100%-2.25rem)] w-full items-end justify-center">
                    {w ? (
                      <>
                        <span
                          className="pointer-events-none absolute z-10 mb-1.5 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs font-semibold text-canvas opacity-0 shadow-lift transition group-hover:opacity-100"
                          style={{ bottom: `${(w.count / top) * 100}%` }}
                        >
                          <span className="num">{w.count}</span> · {weekLabel(w.start)}
                        </span>
                        <div
                          className={`w-full max-w-11 origin-bottom animate-grow rounded-t-[4px] transition-colors ${i === WEEKS - 1 ? 'bg-brand-600' : 'bg-brand-500/70 group-hover:bg-brand-600'}`}
                          style={{ height: w.count ? `${(w.count / top) * 100}%` : '2px', animationDelay: `${i * 60}ms` }}
                        />
                      </>
                    ) : (
                      <div className="skeleton h-1/3 w-full max-w-11 rounded-t-[4px]" />
                    )}
                  </div>
                  <span className="mt-2 h-5 whitespace-nowrap text-[10px] font-medium leading-5 text-muted sm:text-xs">{w ? weekLabel(w.start) : ''}</span>
                </div>
              ))}
            </div>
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
            {STAGES.map((s, i) => {
              const n = data?.stages[s.key] ?? 0;
              const share = stageTotal ? Math.round((n / stageTotal) * 100) : 0;
              return (
                <li key={s.key} className="animate-rise" style={{ animationDelay: `${i * 60}ms` }}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2.5 font-medium text-ink-2">
                      <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-brand-600">
                        <Icon name={s.icon} size={15} />
                      </span>
                      {t(`admin.analytics.funnel.${s.key}`)}
                    </span>
                    <span className="flex items-baseline gap-2">
                      <span className="num font-semibold text-ink">{data ? n : '—'}</span>
                      {data && <span className="num w-9 text-right text-xs text-muted">{share}%</span>}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-brand-50">
                    <div className="h-full rounded-full bg-brand-600 transition-[width] duration-700" style={{ width: `${share}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card title={t('admin.analytics.queues')}>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ['drivers', '/drivers', 'truck'],
                ['shipments', '/shipments', 'package'],
                ['bidding', '/shipments?status=bidding_open', 'route'],
                ['payments', '/payments', 'card'],
              ] as [keyof Analytics['queues'], string, IconName][]
            ).map(([key, href, icon]) => {
              const n = data?.queues[key];
              return (
                <Link key={key} href={`/${lang}/admin${href}`} className="group flex items-center gap-3 rounded-2xl border border-line p-4 transition hover:border-brand-500 hover:bg-brand-50/50">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${n ? 'bg-sun-100 text-sun-ink' : 'bg-brand-50 text-brand-600'}`}>
                    <Icon name={icon} size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="num block text-2xl font-bold text-ink">{n ?? '—'}</span>
                    <span className="block text-xs font-medium text-muted">{t(`admin.cards.${key}`)}</span>
                  </span>
                  <Icon name="chevronRight" size={18} className="text-muted transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                </Link>
              );
            })}
          </div>
        </Card>

        <Card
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
          <ol className="relative grid gap-0">
            {(data?.activity ?? []).map((a, i, all) => (
              <li key={a.id} className="relative flex items-start gap-3 pb-4 last:pb-0">
                {i < all.length - 1 && <span aria-hidden className="absolute left-[5px] top-4 h-full w-px bg-line" />}
                <span className="relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full bg-brand-500 ring-4 ring-brand-50" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-xs text-ink">{a.action}</span>
                  <span className="block text-xs text-muted">
                    {a.reference ?? t(`admin.activity.entities.${a.entity}`, { defaultValue: a.entity })} · {formatMoment(a.at, lang)}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <p className="mt-8 text-xs text-muted">
        <Link href={`/${lang}`} className="link-underline">
          {t('app.name')}
        </Link>{' '}
        · {t('welcome.devNotice')}
      </p>
    </AdminShell>
  );
}
