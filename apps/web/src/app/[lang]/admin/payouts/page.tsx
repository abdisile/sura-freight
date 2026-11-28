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
  driver_id: string;
  kind: string;
  amount_santim: number;
  method: string;
  external_reference: string | null;
  paid_at: string;
  shipment: { reference: string } | null;
  driver: string;
};

async function fetchPayouts(): Promise<Row[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('payouts')
    .select('id, shipment_id, driver_id, kind, amount_santim, method, external_reference, paid_at, shipment:shipments(reference)')
    .order('paid_at', { ascending: false })
    .limit(300);
  if (error) throw error;
  const ids = [...new Set((data ?? []).map((p) => p.driver_id as string))];
  const { data: people } = ids.length ? await supabase.from('profiles').select('id, full_name').in('id', ids) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string) || '—']));
  return ((data ?? []) as unknown as Omit<Row, 'driver'>[]).map((p) => ({ ...p, driver: names.get(p.driver_id) ?? '—' }));
}

/** Staff (record_payouts): ledger of advances (and, from milestone 6, balances) paid to drivers. */
export default function AdminPayoutsPage() {
  const { lang, t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useLiveRefresh(ready ? [{ table: 'payouts' }] : null, () => setVersion((v) => v + 1));

  useEffect(() => {
    if (!ready) return;
    let active = true;
    fetchPayouts().then(
      (next) => active && (setRows(next), setFailed(false)),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [ready, version]);

  const locale = lang === 'en' ? 'en-GB' : `${lang}-ET`;
  const total = (rows ?? []).reduce((sum, r) => sum + r.amount_santim, 0);

  return (
    <AdminShell active="payouts" title={t('admin.money.payoutsTitle')} subtitle={t('admin.money.payoutsSubtitle')} path="/payouts">
      {failed && <p role="alert" className="text-sm text-coral">{t('errors.network')}</p>}
      {!rows && !failed && <p className="text-sm text-muted">…</p>}
      {rows && rows.length === 0 && <p className="text-sm text-muted">{t('admin.money.noPayouts')}</p>}
      {rows && rows.length > 0 && (
        <>
          <p className="text-sm text-muted">{t('admin.money.payoutsTotal', { total: formatSantim(total), count: rows.length })}</p>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-white/[0.04] text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">{t('admin.money.paidAt')}</th>
                  <th className="px-4 py-3 font-medium">{t('admin.shipments.reference')}</th>
                  <th className="px-4 py-3 font-medium">{t('admin.shipments.driver')}</th>
                  <th className="px-4 py-3 font-medium">{t('admin.money.kind')}</th>
                  <th className="px-4 py-3 font-medium">{t('admin.money.amount')}</th>
                  <th className="px-4 py-3 font-medium">{t('admin.money.method')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-white/10">
                    <td className="px-4 py-3">{new Date(r.paid_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      <Link href={`/${lang}/admin/shipments/${r.shipment_id}`} className="underline-offset-2 hover:underline">
                        {r.shipment?.reference}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{r.driver}</td>
                    <td className="px-4 py-3">{t(`admin.money.kinds.${r.kind}`)}</td>
                    <td className="px-4 py-3 tabular-nums">{formatSantim(r.amount_santim)}</td>
                    <td className="px-4 py-3">
                      {t(`admin.money.methods.${r.method}`)}
                      {r.external_reference && <span className="block text-xs text-muted">{r.external_reference}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminShell>
  );
}
