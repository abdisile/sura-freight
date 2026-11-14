'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { createClient } from '@/lib/supabase/client';

// Overview cards. Queues without a milestone yet show "—".
const CARDS = [
  { key: 'drivers', milestone: 3, href: '/drivers' },
  { key: 'shipments', milestone: 4 },
  { key: 'payments', milestone: 5 },
] as const;

/** Staff dashboard. Opens only for an admin with a verified authenticator code (aal2). */
export default function AdminDashboardPage() {
  const { lang, t } = useT();
  const session = useAdminSession();
  const [pendingDrivers, setPendingDrivers] = useState<number | null>(null);

  useEffect(() => {
    if (session.status !== 'ready') return;
    createClient()
      .from('driver_profiles')
      .select('user_id', { count: 'exact', head: true })
      .eq('approval_status', 'pending')
      .then(({ count }) => setPendingDrivers(count ?? null));
  }, [session.status]);

  const name = session.status === 'ready' ? session.name : '';
  const email = session.status === 'ready' ? session.email : '';

  return (
    <AdminShell active="dashboard" title={t('admin.welcome', { name })} subtitle={t('admin.signedInAs', { email })} path="">
      <section className="grid gap-4 sm:grid-cols-3">
        {CARDS.map((card) => {
          const value = card.key === 'drivers' ? pendingDrivers : null;
          const body = (
            <>
              <p className="text-sm text-muted">{t(`admin.cards.${card.key}`)}</p>
              <p className="mt-3 font-display text-3xl font-bold">{value ?? '—'}</p>
              {!('href' in card) && <p className="mt-2 text-xs text-muted">{t('admin.cards.comingIn', { milestone: card.milestone })}</p>}
            </>
          );
          return 'href' in card ? (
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
