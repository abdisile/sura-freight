'use client';

import { fallbackErrorKey, formatSantim, parseBirrToSantim } from '@freight/shared';
import { useCallback, useEffect, useState } from 'react';

import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';
import { formatDay, formatMoment } from '@/lib/format';

type Finance = { driver_price_santim: number; business_fee_santim: number; customer_total_santim: number; advance_santim: number; driver_balance_santim: number };
type Quote = { id: string; total_santim: number; status: string; sent_at: string; expires_at: string | null };
type Payment = {
  id: string;
  method: string;
  payment_account_id: string | null;
  transaction_ref: string;
  amount_claimed_santim: number;
  amount_received_santim: number | null;
  paid_on: string;
  status: string;
  flags: string[];
  rejection_reason: string | null;
  verification_note: string | null;
  proof_id: string;
  created_at: string;
  proofUrl?: string;
  proofMime?: string;
};
type Payout = { kind: string; amount_santim: number; method: string; external_reference: string | null; paid_at: string };
type MoneyData = { finance: Finance | null; quotes: Quote[]; payments: Payment[]; payouts: Payout[]; accounts: Map<string, string> };

async function fetchMoney(shipmentId: string): Promise<MoneyData> {
  const supabase = createClient();
  const [finance, quotes, payments, payouts, accounts] = await Promise.all([
    supabase.from('booking_finance').select('*').eq('shipment_id', shipmentId).maybeSingle(),
    supabase.from('quotes').select('id, total_santim, status, sent_at, expires_at').eq('shipment_id', shipmentId).order('sent_at', { ascending: false }),
    supabase.from('payments').select('*').eq('shipment_id', shipmentId).order('created_at', { ascending: false }),
    supabase.from('payouts').select('kind, amount_santim, method, external_reference, paid_at').eq('shipment_id', shipmentId).order('paid_at'),
    supabase.from('payment_accounts').select('id, provider'),
  ]);
  const error = finance.error ?? quotes.error ?? payments.error ?? payouts.error ?? accounts.error;
  if (error) throw error;
  const list = (payments.data ?? []) as Payment[];
  if (list.length) {
    const { data: proofs } = await supabase.from('payment_proofs').select('id, storage_path, mime_type').in('id', list.map((p) => p.proof_id));
    await Promise.all(
      list.map(async (p) => {
        const proof = (proofs ?? []).find((x) => x.id === p.proof_id);
        if (!proof) return;
        const { data } = await supabase.storage.from('payment-proofs').createSignedUrl(proof.storage_path as string, 300);
        p.proofUrl = data?.signedUrl;
        p.proofMime = proof.mime_type as string;
      }),
    );
  }
  return {
    finance: (finance.data as Finance) ?? null,
    quotes: (quotes.data ?? []) as Quote[],
    payments: list,
    payouts: (payouts.data ?? []) as Payout[],
    accounts: new Map((accounts.data ?? []).map((a) => [a.id as string, a.provider as string])),
  };
}

const nowLocal = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const birr = (santim: number | null | undefined) => (santim == null ? '' : (santim / 100).toFixed(2));

/** Staff money steps for one booking: quote → wait for payment → verify → record advance. Live. */
export function MoneyStep({ shipmentId, status, reference, driverPrice }: { shipmentId: string; status: string; reference: string; driverPrice: number | null }) {
  const { lang, t } = useT();
  const [data, setData] = useState<MoneyData | null>(null);
  // null = not typed yet: show the saved values.
  const [fee, setFee] = useState<string | null>(null);
  const [advance, setAdvance] = useState<string | null>(null);
  const [received, setReceived] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [method, setMethod] = useState('bank_transfer');
  const [externalRef, setExternalRef] = useState('');
  const [paidAt, setPaidAt] = useState(nowLocal);
  const [busy, setBusy] = useState<string | null>(null);
  // An error belongs to the status it was shown in; a confirmation shows for a few seconds.
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string; status: string } | null>(null);
  // One key per decision attempt: pressing again (or a retried request) cannot act twice.
  const [keys, setKeys] = useState(() => ({ verify: crypto.randomUUID(), reject: crypto.randomUUID(), advance: crypto.randomUUID() }));

  const reload = useCallback(() => {
    fetchMoney(shipmentId).then(setData, () => {});
  }, [shipmentId]);
  useEffect(() => {
    fetchMoney(shipmentId).then(setData, () => {});
  }, [shipmentId]);
  useLiveRefresh(
    [
      { table: 'quotes', filter: `shipment_id=eq.${shipmentId}` },
      { table: 'payments', filter: `shipment_id=eq.${shipmentId}` },
      { table: 'payouts', filter: `shipment_id=eq.${shipmentId}` },
      { table: 'booking_finance', filter: `shipment_id=eq.${shipmentId}` },
    ],
    reload,
  );

  if (!data) return <p className="text-sm text-muted" aria-busy="true">…</p>;

  const supabase = createClient();
  const moment = (iso: string) => formatMoment(iso, lang);
  const openQuote = data.quotes.find((q) => q.status === 'sent' || q.status === 'accepted');
  const pending = data.payments.find((p) => p.status === 'submitted');
  const advancePayout = data.payouts.find((p) => p.kind === 'advance');

  function explain(error: { code?: string; hint?: string; message?: string }) {
    if (error.code === '42501') return t('admin.review.errors.notAllowed');
    return error.hint && t(`admin.money.errors.${error.hint}`) !== `admin.money.errors.${error.hint}` ? t(`admin.money.errors.${error.hint}`) : t(fallbackErrorKey(error));
  }
  async function run(action: string, call: () => PromiseLike<{ error: { code?: string; hint?: string } | null; data?: unknown }>, done: string) {
    setBusy(action);
    setMessage(null);
    const { error, data: result } = await call();
    setBusy(null);
    if (error) {
      setMessage({ tone: 'error', text: explain(error), status });
      return;
    }
    const success = { tone: 'success' as const, text: t(action === 'verify' && result === 'submitted' ? 'admin.money.done.underpaid' : done), status };
    setMessage(success);
    setTimeout(() => setMessage((current) => (current === success ? null : current)), 8000);
    setKeys({ verify: crypto.randomUUID(), reject: crypto.randomUUID(), advance: crypto.randomUUID() });
    reload();
  }

  // ---- Quote ---------------------------------------------------------------------------------
  const feeText = fee ?? (data.finance ? birr(data.finance.business_fee_santim) : '');
  const advanceText = advance ?? (data.finance ? birr(data.finance.advance_santim) : '0');
  const feeSantim = parseBirrToSantim(feeText);
  const advanceSantim = parseBirrToSantim(advanceText);
  const quoteValid =
    driverPrice != null && feeSantim != null && !Number.isNaN(feeSantim) && feeSantim >= 0 && advanceSantim != null && !Number.isNaN(advanceSantim) && advanceSantim >= 0 && advanceSantim <= driverPrice;

  return (
    <div className="grid gap-5">
      {(status === 'driver_selected' || status === 'quoted') && driverPrice != null && (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!quoteValid) {
              setMessage({ tone: 'error', text: t('admin.money.errors.invalid_amounts'), status });
              return;
            }
            void run(
              'quote',
              () => supabase.rpc('admin_send_quote', { p_shipment_id: shipmentId, p_fee_santim: feeSantim, p_advance_santim: advanceSantim }),
              status === 'quoted' ? 'admin.money.done.requoted' : 'admin.money.done.quoted',
            );
          }}
        >
          <h3 className="font-display text-base font-bold">{t(status === 'quoted' ? 'admin.money.requote' : 'admin.money.quote')}</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <Labelled label={t('admin.money.driverPrice')}>
              <p className="py-2 font-semibold tabular-nums">{formatSantim(driverPrice)}</p>
            </Labelled>
            <Labelled label={t('admin.money.fee')}>
              <input inputMode="decimal" value={feeText} onChange={(e) => setFee(e.target.value)} placeholder="1500" className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 tabular-nums" />
            </Labelled>
            <Labelled label={t('admin.money.advance')}>
              <input inputMode="decimal" value={advanceText} onChange={(e) => setAdvance(e.target.value)} placeholder="0" className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 tabular-nums" />
            </Labelled>
          </div>
          <div className="grid gap-2 rounded-xl bg-surface p-3 text-sm sm:grid-cols-2">
            <p>
              <span className="text-muted">{t('admin.money.customerTotal')}: </span>
              <strong className="tabular-nums">{quoteValid ? formatSantim(driverPrice + (feeSantim as number)) : '—'}</strong>
            </p>
            <p>
              <span className="text-muted">{t('admin.money.driverBalance')}: </span>
              <strong className="tabular-nums">{quoteValid ? formatSantim(driverPrice - (advanceSantim as number)) : '—'}</strong>
            </p>
          </div>
          <p className="text-xs text-muted">{t('admin.money.quoteHint')}</p>
          <div>
            <Primary busy={busy === 'quote'} submit>
              {t(status === 'quoted' ? 'admin.money.sendNewQuote' : 'admin.money.sendQuote')}
            </Primary>
          </div>
        </form>
      )}

      {openQuote && (
        <p className="text-sm">
          {t('admin.money.quoteLine', { total: formatSantim(openQuote.total_santim), status: t(`admin.money.quoteStatuses.${openQuote.status}`), at: moment(openQuote.sent_at) })}
        </p>
      )}

      {status === 'awaiting_payment' && <p className="text-sm text-muted">{t('admin.money.waitingPayment', { reference })}</p>}

      {/* ---- Payment verification ------------------------------------------------------------- */}
      {status === 'payment_review' && pending && (
        <div className="grid gap-4">
          <h3 className="font-display text-base font-bold">{t('admin.money.verifyTitle')}</h3>
          <div className="grid gap-1 text-sm">
            <Line label={t('admin.money.method')} value={`${t(`admin.money.methods.${pending.method}`)}${pending.payment_account_id ? ` · ${data.accounts.get(pending.payment_account_id) ?? ''}` : ''}`} />
            <Line label={t('admin.money.txnRef')} value={pending.transaction_ref} />
            <Line label={t('admin.money.claimed')} value={formatSantim(pending.amount_claimed_santim)} />
            <Line label={t('admin.money.quoted')} value={openQuote ? formatSantim(openQuote.total_santim) : '—'} />
            <Line label={t('admin.money.paidOn')} value={formatDay(pending.paid_on, lang)} />
          </div>
          {pending.flags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {pending.flags.map((f) => (
                <span key={f} className="rounded-full border border-danger/50 px-2.5 py-0.5 text-xs font-semibold text-danger">
                  {t(`admin.money.flags.${f}`)}
                </span>
              ))}
            </div>
          )}
          {pending.proofUrl &&
            (pending.proofMime === 'application/pdf' ? (
              <iframe title={t('admin.money.proof')} src={pending.proofUrl} className="h-[420px] w-full rounded-xl bg-white" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived private link
              <img src={pending.proofUrl} alt={t('admin.money.proof')} className="max-h-[420px] w-full rounded-xl border border-line object-contain" />
            ))}
          <div className="grid gap-3 sm:grid-cols-2">
            <Labelled label={t('admin.money.received')}>
              <input
                inputMode="decimal"
                value={received ?? birr(pending.amount_received_santim ?? pending.amount_claimed_santim)}
                onChange={(e) => setReceived(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 tabular-nums"
              />
            </Labelled>
            <Labelled label={t('admin.money.internalNote')}>
              <input value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15" />
            </Labelled>
          </div>
          <Labelled label={t('admin.money.rejectReason')}>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('admin.money.rejectReasonHint')} className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 placeholder:text-muted" />
          </Labelled>
          <div className="flex flex-wrap gap-2">
            <Primary
              busy={busy === 'verify'}
              onClick={() => {
                const amount = parseBirrToSantim(received ?? birr(pending.amount_received_santim ?? pending.amount_claimed_santim));
                if (amount == null || Number.isNaN(amount)) {
                  setMessage({ tone: 'error', text: t('errors.amountInvalid'), status });
                  return;
                }
                void run(
                  'verify',
                  () =>
                    supabase.rpc('admin_verify_payment', {
                      p_payment_id: pending.id, p_decision: 'verify', p_amount_received_santim: amount, p_reason: null, p_note: note || null, p_idempotency_key: keys.verify,
                    }),
                  'admin.money.done.verified',
                );
              }}
            >
              {t('admin.money.verify')}
            </Primary>
            <button
              type="button"
              disabled={busy === 'reject'}
              onClick={() =>
                run(
                  'reject',
                  () =>
                    supabase.rpc('admin_verify_payment', {
                      p_payment_id: pending.id, p_decision: 'reject', p_amount_received_santim: parseBirrToSantim(received ?? '') || null, p_reason: reason || null, p_note: note || null, p_idempotency_key: keys.reject,
                    }),
                  'admin.money.done.rejected',
                )
              }
              className="rounded-full border border-line px-5 py-2 text-sm font-semibold hover:bg-brand-50 disabled:opacity-50"
            >
              {t('admin.money.reject')}
            </button>
          </div>
        </div>
      )}

      {/* ---- Advance -------------------------------------------------------------------------- */}
      {status === 'paid' && data.finance && !advancePayout && (
        <div className="grid gap-4">
          <h3 className="font-display text-base font-bold">{t('admin.money.advanceTitle', { amount: formatSantim(data.finance.advance_santim) })}</h3>
          <p className="text-sm text-muted">{t('admin.money.advanceHint')}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Labelled label={t('admin.money.method')}>
              <select
                value={data.finance.advance_santim === 0 ? 'none' : method}
                disabled={data.finance.advance_santim === 0}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
              >
                {(data.finance.advance_santim === 0 ? ['none'] : ['bank_transfer', 'mobile_money', 'cash']).map((m) => (
                  <option key={m} value={m}>
                    {t(`admin.money.methods.${m}`)}
                  </option>
                ))}
              </select>
            </Labelled>
            <Labelled label={t('admin.money.externalRef')}>
              <input value={externalRef} onChange={(e) => setExternalRef(e.target.value)} className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15" />
            </Labelled>
            <Labelled label={t('admin.money.paidAt')}>
              <input type="datetime-local" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15" />
            </Labelled>
          </div>
          <div>
            <Primary
              busy={busy === 'advance'}
              onClick={() =>
                run(
                  'advance',
                  () =>
                    supabase.rpc('admin_record_advance', {
                      p_shipment_id: shipmentId,
                      p_method: data.finance!.advance_santim === 0 ? 'none' : method,
                      p_external_reference: externalRef || null,
                      p_paid_at: new Date(paidAt).toISOString(),
                      p_idempotency_key: keys.advance,
                    }),
                  'admin.money.done.advance',
                )
              }
            >
              {t('admin.money.recordAdvance')}
            </Primary>
          </div>
        </div>
      )}

      {advancePayout && (
        <p className="rounded-xl border border-danger/40 bg-danger-100 p-3 text-sm">
          {t('admin.money.advanceRecorded', {
            amount: formatSantim(advancePayout.amount_santim),
            method: t(`admin.money.methods.${advancePayout.method}`),
            at: moment(advancePayout.paid_at),
          })}
          {advancePayout.external_reference ? ` · ${advancePayout.external_reference}` : ''}
        </p>
      )}

      {data.payments.filter((p) => p.status !== 'submitted').length > 0 && (
        <div className="grid gap-1 text-xs text-muted">
          <p className="font-semibold">{t('admin.money.history')}</p>
          {data.payments
            .filter((p) => p.status !== 'submitted')
            .map((p) => (
              <p key={p.id}>
                {moment(p.created_at)} · {formatSantim(p.amount_claimed_santim)} · {p.transaction_ref} · {t(`admin.money.paymentStatuses.${p.status}`)}
                {p.rejection_reason ? ` · “${p.rejection_reason}”` : ''}
              </p>
            ))}
        </div>
      )}

      {message && (message.tone === 'success' || message.status === status) && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={`text-sm ${message.tone === 'error' ? 'text-danger' : ''}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}

function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="text-muted">{label}</span>
      {children}
    </label>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex justify-between gap-4 border-t border-line py-1.5 first:border-t-0">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium tabular-nums">{value}</span>
    </p>
  );
}

function Primary({ children, onClick, busy, submit }: { children: React.ReactNode; onClick?: () => void; busy?: boolean; submit?: boolean }) {
  return (
    <button type={submit ? 'submit' : 'button'} onClick={onClick} disabled={busy} className="rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">
      {busy ? '…' : children}
    </button>
  );
}
