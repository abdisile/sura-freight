'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';

type Counts = { drivers: number | null; shipments: number | null; bidding: number | null };

async function fetchCounts(): Promise<Counts> {
  const supabase = createClient();
  const count = async (table: string, column: string, value: string) =>
    (await supabase.from(table).select(column, { count: 'exact', head: true }).eq(column, value)).count ?? null;
  const [drivers, shipments, bidding] = await Promise.all([
    count('driver_profiles', 'approval_status', 'pending'),
    count('shipments', 'status', 'submitted'),
    count('shipments', 'status', 'bidding_open'),
  ]);
  return { drivers, shipments, bidding };
}

/** Staff dashboard. Opens only for an admin with a verified authenticator code (aal2). Counts update live. */
export default function AdminDashboardPage() {
  const { lang, t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const [counts, setCounts] = useState<Counts>({ drivers: null, shipments: null, bidding: null });

  const load = useCallback(() => {
    fetchCounts().then(setCounts, () => {});
  }, []);
  useEffect(() => {
    if (ready) fetchCounts().then(setCounts, () => {});
  }, [ready]);
  useLiveRefresh(ready ? [{ table: 'driver_profiles' }, { table: 'shipments' }] : null, load);

  const cards = [
    { key: 'drivers', value: counts.drivers, href: '/drivers' },
    { key: 'shipments', value: counts.shipments, href: '/shipments' },
    { key: 'bidding', value: counts.bidding, href: '/shipments?status=bidding_open' },
    { key: 'payments', value: null, milestone: 5 },
  ];

  const name = ready ? session.name : '';
  const email = ready ? session.email : '';

  return (
    <AdminShell active="dashboard" title={t('admin.welcome', { name })} subtitle={t('admin.signedInAs', { email })} path="">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const body = (
            <>
              <p className="text-sm text-muted">{t(`admin.cards.${card.key}`)}</p>
              <p className="mt-3 font-display text-3xl font-bold tabular-nums">{card.value ?? '—'}</p>
              {card.milestone && <p className="mt-2 text-xs text-muted">{t('admin.cards.comingIn', { milestone: card.milestone })}</p>}
            </>
          );
          return card.href ? (
            <Link key={card.key} href={`/${lang}/admin${card.href}`} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 hover:bg-white/[0.08]">
              {body}
            </Link>
          ) : (
            <div key={card.key} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              {body}
            </div>
          );
        })}
      </section>

      <p className="mt-10 text-xs text-muted">
        <Link href={`/${lang}`} className="link-underline">
          {t('app.name')}
        </Link>{' '}
        · {t('welcome.devNotice')}
      </p>
    </AdminShell>
  );
}
