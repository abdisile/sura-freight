'use client';

import { formatSantim } from '@freight/shared';
import { loadMyAssignments, type MyAssignment } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { DataTable, type Column } from '@/components/app/DataTable';
import { EmptyState, Notice, StatCard, StatusChip } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

/** The step a driver may know about, as a chip (same wording as before). */
function chipFor(a: MyAssignment) {
  const advancePaid = !!a.money?.advance_paid_at;
  const step = a.bookingStatus;
  const moving = !!step && advancePaid && !['paid', 'advance_paid'].includes(step);
  return { status: moving ? step! : advancePaid ? 'advance_paid' : 'awaiting_payment', label: moving ? `assignment.chips.${step}` : advancePaid ? 'deliveries.readySoon' : 'deliveries.waitingPayment', live: step === 'in_transit' };
}

/** Driver website: jobs this driver was selected for, with their own amounts only. Live. */
export default function DriverDeliveriesPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [items, setItems] = useState<MyAssignment[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    loadMyAssignments().then(
      (rows) => {
        setItems(rows);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    if (userId) load();
  }, [userId, load]);
  useLiveRefresh(userId ? [{ table: 'assignments', filter: `driver_id=eq.${userId}` }, { table: 'payouts', filter: `driver_id=eq.${userId}` }] : null, load);

  const count = (status: MyAssignment['status']) => (items ? items.filter((a) => a.status === status).length : null);
  const href = (a: MyAssignment) => `/${lang}/driver/deliveries/${a.id}`;

  const columns: Column<MyAssignment>[] = [
    {
      key: 'route',
      header: t('web.cols.route'),
      mobile: 'title',
      sortValue: (a) => (a.job ? `${a.job.pickup_city} ${a.job.delivery_city}` : null),
      cell: (a) =>
        a.job ? (
          <Link href={href(a)} className="font-semibold text-ink hover:text-brand-600">
            {a.job.pickup_city} <span className="text-brand-500">→</span> {a.job.delivery_city}
          </Link>
        ) : (
          '—'
        ),
    },
    { key: 'job', header: t('web.cols.job'), sortValue: (a) => a.job?.job_code, cell: (a) => <span className="num text-ink-2">{a.job?.job_code ?? '—'}</span> },
    {
      key: 'collection',
      header: t('web.cols.collection'),
      sortValue: (a) => a.job?.collection_date,
      cell: (a) =>
        a.job ? (
          <span className="whitespace-nowrap text-ink-2">
            {formatDay(a.job.collection_date, lang)} · {t(`request.windows.${a.job.collection_window}`)}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'price',
      header: t('web.cols.agreedPrice'),
      align: 'right',
      sortValue: (a) => a.money?.agreed_driver_price_santim,
      cell: (a) =>
        a.money ? (
          <span className="num whitespace-nowrap font-semibold text-ink">{formatSantim(a.money.agreed_driver_price_santim)}</span>
        ) : (
          '—'
        ),
    },
    {
      key: 'status',
      header: t('web.cols.status'),
      mobile: 'badge',
      cell: (a) => {
        const chip = chipFor(a);
        return (
          <StatusChip status={chip.status} live={chip.live}>
            {t(chip.label)}
          </StatusChip>
        );
      },
    },
  ];

  return (
    <UserShell role="driver" active="/driver/deliveries" path="/driver/deliveries" title={t('nav.driver.deliveries')}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      <section aria-label={t('web.home.summary')} className="mb-6 grid gap-3 sm:grid-cols-2 sm:gap-4">
        <StatCard icon="truck" label={t('web.driverHome.statActive')} value={count('active')} />
        <StatCard icon="checkCircle" tone="success" label={t('web.driverHome.statDone')} value={count('completed')} delay={60} />
      </section>
      <DataTable
        label={t('nav.driver.deliveries')}
        rows={items}
        columns={columns}
        rowKey={(a) => a.id}
        rowHref={href}
        initialSort={{ key: 'collection', dir: 'desc' }}
        empty={<EmptyState icon="truck" title={t('deliveries.empty')} />}
      />
    </UserShell>
  );
}
