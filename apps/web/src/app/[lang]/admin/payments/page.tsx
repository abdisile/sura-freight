'use client';

import { formatSantim } from '@freight/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';

type Row = {
  id: string;
  shipment_id: string;
  amount_claimed_santim: number;
  transaction_ref: string;
  flags: string[];
  status: string;
  created_at: string;
  shipment: { reference: string } | null;
  quote: { total_santim: number } | null;
};

async function fetchPayments(showAll: boolean): Promise<Row[]> {
  let query = createClient()
    .from('payments')
    .select('id, shipment_id, amount_claimed_santim, transaction_ref, flags, status, created_at, shipment:shipments(reference), quote:quotes(total_santim)')
    .order('created_at', { ascending: !showAll })
    .limit(200);
  if (!showAll) query = query.eq('status', 'submitted');
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as Row[];
}

/** Staff (verify_payments): payments waiting for verification, oldest first. Live. */
export default function AdminPaymentsPage() {
  const { lang, t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const [showAll, setShowAll] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useLiveRefresh(ready ? [{ table: 'payments' }] : null, () => setVersion((v) => v + 1));

  useEffect(() => {
    if (!ready) return;
    let active = true;
    fetchPayments(showAll).then(
      (next) => active && (setRows(next), setFailed(false)),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [ready, showAll, version]);

  const locale = lang === 'en' ? 'en-GB' : `${lang}-ET`;

  return (
    <AdminShell active="payments" title={t('admin.money.paymentsTitle')} subtitle={t('admin.money.paymentsSubtitle')} path="/payments">
      <div className="flex gap-2">
        {[false, true].map((all) => (
          <button
            key={String(all)}
            type="button"
            onClick={() => {
              setRows(null);
              setShowAll(all);
            }}
            className={`rounded-full px-4 py-1.5 text-sm ${showAll === all ? 'bg-coral font-semibold text-navy' : 'border border-white/15 hover:bg-white/10'}`}
          >
            {t(all ? 'admin.shipments.all' : 'admin.money.toVerify')}
          </button>
        ))}
      </div>
      {failed && <p role="alert" className="mt-6 text-sm text-coral">{t('errors.network')}</p>}
      {!rows && !failed && <p className="mt-6 text-sm text-muted">…</p>}
      {rows && rows.length === 0 && <p className="mt-6 text-sm text-muted">{t('admin.money.noPayments')}</p>}
      {rows && rows.length > 0 && (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-white/[0.04] text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{t('admin.shipments.reference')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.money.claimed')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.money.quoted')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.money.txnRef')}</th>
                <th className="px-4 py-3 font-medium">{t('admin.money.submitted')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-white/10 align-top">
                  <td className="px-4 py-3 font-semibold tabular-nums">
                    {r.shipment?.reference}
                    {showAll && <span className="block text-xs font-normal text-muted">{t(`admin.money.paymentStatuses.${r.status}`)}</span>}
                  </td>
                  <td className={`px-4 py-3 tabular-nums ${r.quote && r.amount_claimed_santim !== r.quote.total_santim ? 'text-coral' : ''}`}>{formatSantim(r.amount_claimed_santim)}</td>
                  <td className="px-4 py-3 tabular-nums">{r.quote ? formatSantim(r.quote.total_santim) : '—'}</td>
                  <td className="px-4 py-3">
                    {r.transaction_ref}
                    {r.flags.map((f) => (
                      <span key={f} className="ml-2 rounded-full border border-coral px-2 py-0.5 text-xs text-coral">
                        {t(`admin.money.flags.${f}`)}
                      </span>
                    ))}
                  </td>
                  <td className="px-4 py-3">{new Date(r.created_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/${lang}/admin/shipments/${r.shipment_id}`} className="rounded-full border border-white/20 px-3 py-1.5 font-semibold hover:bg-white/10">
                      {t('admin.drivers.open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminShell>
  );
}
