'use client';

import { fallbackErrorKey, formatSantim, parseBirrToSantim } from '@freight/shared';
import { useCallback, useEffect, useState } from 'react';

import { StatusChip } from '@/components/app/ui';
import { Icon } from '@/components/icons';
import { formatDay, formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';

import { inputCls, Item, Items, Labelled, Message, nowLocal, PrimaryButton, SecondaryButton } from './parts';

/*
 * Money on the staff booking page: the quote, the customer's payment and its verification, and the
 * driver's advance. Amounts are integer santim (formatSantim shows birr); every change goes through
 * the existing RPCs (admin_send_quote, admin_verify_payment, admin_record_advance), which check the
 * permission, the booking's step and the amounts again, and write the audit row. Verifying and
 * paying use a fresh idempotency key per decision, so pressing twice cannot act twice.
 */

export type Finance = { driver_price_santim: number; business_fee_santim: number; customer_total_santim: number; advance_santim: number; driver_balance_santim: number };
type Quote = { id: string; total_santim: number; status: string; sent_at: string; expires_at: string | null };
export type Payment = {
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
export type Payout = { kind: string; amount_santim: number; method: string; external_reference: string | null; paid_at: string };
export type MoneyData = { finance: Finance | null; quotes: Quote[]; payments: Payment[]; payouts: Payout[]; accounts: Map<string, string> };

async function fetchMoney(shipmentId: string): Promise<MoneyData> {
  const supabase = createClient();
  // Payments and payouts come back only for staff with those permissions (row security).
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
        // A short-lived private link (the bucket is private; staff with verify_payments may read it).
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

/** The booking's money, kept up to date live. */
export function useMoney(shipmentId: string, enabled: boolean) {
  const [data, setData] = useState<MoneyData | null>(null);
  const reload = useCallback(() => {
    fetchMoney(shipmentId).then(setData, () => {});
  }, [shipmentId]);
  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);
  useLiveRefresh(
    enabled
      ? [
          { table: 'quotes', filter: `shipment_id=eq.${shipmentId}` },
          { table: 'payments', filter: `shipment_id=eq.${shipmentId}` },
          { table: 'payouts', filter: `shipment_id=eq.${shipmentId}` },
          { table: 'booking_finance', filter: `shipment_id=eq.${shipmentId}` },
        ]
      : null,
    reload,
  );
  return { data, reload };
}

const birr = (santim: number | null | undefined) => (santim == null ? '' : (santim / 100).toFixed(2));

type Outcome = { tone: 'error' | 'success'; text: string } | null;

/** Runs an RPC and turns its answer into a message (errors stay; confirmations fade). */
function useRun(errorPrefix: string) {
  const { t } = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Outcome>(null);
  const explain = (error: { code?: string; hint?: string }) => {
    if (error.code === '42501') return t('admin.review.errors.notAllowed');
    const key = `${errorPrefix}.${error.hint}`;
    return error.hint && t(key) !== key ? t(key) : t(fallbackErrorKey(error));
  };
  async function run(action: string, call: () => PromiseLike<{ error: { code?: string; hint?: string } | null; data?: unknown }>, done: (result: unknown) => string, onDone?: () => void) {
    setBusy(action);
    setMessage(null);
    const { error, data } = await call();
    setBusy(null);
    if (error) {
      setMessage({ tone: 'error', text: explain(error) });
      return false;
    }
    const success = { tone: 'success' as const, text: done(data) };
    setMessage(success);
    setTimeout(() => setMessage((current) => (current === success ? null : current)), 8000);
    onDone?.();
    return true;
  }
  return { busy, message, setMessage, run };
}

/** Driver price, fee and advance → the customer's total and the driver's balance (checked again by the RPC). */
export function QuoteForm({ shipmentId, status, driverPrice, finance, onDone }: { shipmentId: string; status: string; driverPrice: number; finance: Finance | null; onDone: () => void }) {
  const { t } = useT();
  const [fee, setFee] = useState<string | null>(null);
  const [advance, setAdvance] = useState<string | null>(null);
  const { busy, message, setMessage, run } = useRun('admin.money.errors');

  const feeText = fee ?? (finance ? birr(finance.business_fee_santim) : '');
  const advanceText = advance ?? (finance ? birr(finance.advance_santim) : '0');
  const feeSantim = parseBirrToSantim(feeText);
  const advanceSantim = parseBirrToSantim(advanceText);
  const valid =
    feeSantim != null && !Number.isNaN(feeSantim) && feeSantim >= 0 && advanceSantim != null && !Number.isNaN(advanceSantim) && advanceSantim >= 0 && advanceSantim <= driverPrice;
  const requote = status === 'quoted';

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) {
          setMessage({ tone: 'error', text: t('admin.money.errors.invalid_amounts') });
          return;
        }
        void run(
          'quote',
          () => createClient().rpc('admin_send_quote', { p_shipment_id: shipmentId, p_fee_santim: feeSantim, p_advance_santim: advanceSantim }),
          () => t(requote ? 'admin.money.done.requoted' : 'admin.money.done.quoted'),
          () => {
            setFee(null);
            setAdvance(null);
            onDone();
          },
        );
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Labelled label={t('admin.money.driverPrice')}>
          <p className="num rounded-lg border border-line bg-wash px-3 py-2.5 text-sm font-semibold text-ink">{formatSantim(driverPrice)}</p>
        </Labelled>
        <Labelled label={t('admin.money.fee')}>
          <input inputMode="decimal" value={feeText} onChange={(e) => setFee(e.target.value)} placeholder="1500" className={`${inputCls} num`} />
        </Labelled>
        <Labelled label={t('admin.money.advance')}>
          <input inputMode="decimal" value={advanceText} onChange={(e) => setAdvance(e.target.value)} placeholder="0" className={`${inputCls} num`} />
        </Labelled>
      </div>
      <div className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2">
        <p className="bg-surface px-3.5 py-3 text-sm">
          <span className="block text-muted">{t('admin.money.customerTotal')}</span>
          <strong className="num text-lg text-ink">{valid ? formatSantim(driverPrice + (feeSantim as number)) : '—'}</strong>
        </p>
        <p className="bg-surface px-3.5 py-3 text-sm">
          <span className="block text-muted">{t('admin.money.driverBalance')}</span>
          <strong className="num text-lg text-ink">{valid ? formatSantim(driverPrice - (advanceSantim as number)) : '—'}</strong>
        </p>
      </div>
      <p className="text-xs text-muted">{t('admin.money.quoteHint')}</p>
      <Message message={message} />
      <div>
        <PrimaryButton busy={busy === 'quote'} submit>
          {t(requote ? 'admin.money.sendNewQuote' : 'admin.money.sendQuote')}
        </PrimaryButton>
      </div>
    </form>
  );
}

/** Check the customer's payment against the account, then verify or reject it. */
export function VerifyForm({ data, onDone }: { data: MoneyData; onDone: () => void }) {
  const { lang, t } = useT();
  const pending = data.payments.find((p) => p.status === 'submitted');
  const quote = data.quotes.find((q) => q.status === 'accepted' || q.status === 'sent');
  const [received, setReceived] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [keys, setKeys] = useState(() => ({ verify: crypto.randomUUID(), reject: crypto.randomUUID() }));
  const { busy, message, setMessage, run } = useRun('admin.money.errors');
  if (!pending) return <p className="text-sm text-muted">{t('admin.money.noPayments')}</p>;

  const receivedText = received ?? birr(pending.amount_received_santim ?? pending.amount_claimed_santim);
  const after = () => {
    setKeys({ verify: crypto.randomUUID(), reject: crypto.randomUUID() });
    setReceived(null);
    setReason('');
    setNote('');
    onDone();
  };
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Items>
          <Item label={t('admin.money.method')}>
            {t(`admin.money.methods.${pending.method}`)}
            {pending.payment_account_id ? ` · ${data.accounts.get(pending.payment_account_id) ?? ''}` : ''}
          </Item>
          <Item label={t('admin.money.txnRef')}>
            <span className="num font-semibold">{pending.transaction_ref}</span>
          </Item>
          <Item label={t('admin.money.claimed')}>
            <span className="num font-semibold">{formatSantim(pending.amount_claimed_santim)}</span>
          </Item>
          <Item label={t('admin.money.quoted')}>
            <span className="num">{quote ? formatSantim(quote.total_santim) : '—'}</span>
          </Item>
          <Item label={t('admin.money.paidOn')}>{formatDay(pending.paid_on, lang)}</Item>
        </Items>
        <div className="grid content-start gap-2">
          {pending.flags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {pending.flags.map((f) => (
                <span key={f} className="inline-flex items-center gap-1 rounded-md bg-danger-100 px-2 py-1 text-xs font-semibold text-danger">
                  <Icon name="x" size={12} strokeWidth={3} />
                  {t(`admin.money.flags.${f}`)}
                </span>
              ))}
            </div>
          )}
          {pending.proofUrl &&
            (pending.proofMime === 'application/pdf' ? (
              <iframe title={t('admin.money.proof')} src={pending.proofUrl} className="h-72 w-full rounded-lg border border-line bg-white" />
            ) : (
              <a href={pending.proofUrl} target="_blank" rel="noreferrer noopener" className="block overflow-hidden rounded-lg border border-line bg-wash">
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived private link */}
                <img src={pending.proofUrl} alt={t('admin.money.proof')} className="max-h-72 w-full object-contain" />
              </a>
            ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Labelled label={t('admin.money.received')}>
          <input inputMode="decimal" value={receivedText} onChange={(e) => setReceived(e.target.value)} className={`${inputCls} num`} />
        </Labelled>
        <Labelled label={t('admin.money.internalNote')}>
          <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
        </Labelled>
      </div>
      <Labelled label={t('admin.money.rejectReason')}>
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('admin.money.rejectReasonHint')} className={inputCls} />
      </Labelled>
      <Message message={message} />
      <div className="flex flex-wrap gap-2">
        <PrimaryButton
          busy={busy === 'verify'}
          disabled={!!busy}
          onClick={() => {
            const amount = parseBirrToSantim(receivedText);
            if (amount == null || Number.isNaN(amount)) {
              setMessage({ tone: 'error', text: t('errors.amountInvalid') });
              return;
            }
            void run(
              'verify',
              () =>
                createClient().rpc('admin_verify_payment', {
                  p_payment_id: pending.id,
                  p_decision: 'verify',
                  p_amount_received_santim: amount,
                  p_reason: null,
                  p_note: note || null,
                  p_idempotency_key: keys.verify,
                }),
              (result) => t(result === 'submitted' ? 'admin.money.done.underpaid' : 'admin.money.done.verified'),
              after,
            );
          }}
        >
          <Icon name="check" size={16} strokeWidth={2.5} />
          {t('admin.money.verify')}
        </PrimaryButton>
        <SecondaryButton
          busy={busy === 'reject'}
          disabled={!!busy}
          onClick={() =>
            run(
              'reject',
              () =>
                createClient().rpc('admin_verify_payment', {
                  p_payment_id: pending.id,
                  p_decision: 'reject',
                  p_amount_received_santim: parseBirrToSantim(received ?? '') || null,
                  p_reason: reason || null,
                  p_note: note || null,
                  p_idempotency_key: keys.reject,
                }),
              () => t('admin.money.done.rejected'),
              after,
            )
          }
        >
          {t('admin.money.reject')}
        </SecondaryButton>
      </div>
    </div>
  );
}

/** Record the driver's advance, paid outside the system (or zero, recorded explicitly). */
export function AdvanceForm({ shipmentId, finance, onDone }: { shipmentId: string; finance: Finance; onDone: () => void }) {
  const { t } = useT();
  const zero = finance.advance_santim === 0;
  const [method, setMethod] = useState('bank_transfer');
  const [externalRef, setExternalRef] = useState('');
  const [paidAt, setPaidAt] = useState(nowLocal);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const { busy, message, run } = useRun('admin.money.errors');
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted">{t('admin.money.advanceHint')}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Labelled label={t('admin.money.method')}>
          <select value={zero ? 'none' : method} disabled={zero} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
            {(zero ? ['none'] : ['bank_transfer', 'mobile_money', 'cash']).map((m) => (
              <option key={m} value={m}>
                {t(`admin.money.methods.${m}`)}
              </option>
            ))}
          </select>
        </Labelled>
        <Labelled label={t('admin.money.externalRef')}>
          <input value={externalRef} onChange={(e) => setExternalRef(e.target.value)} className={inputCls} />
        </Labelled>
        <Labelled label={t('admin.money.paidAt')}>
          <input type="datetime-local" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} className={inputCls} />
        </Labelled>
      </div>
      <Message message={message} />
      <div>
        <PrimaryButton
          busy={busy === 'advance'}
          onClick={() =>
            run(
              'advance',
              () =>
                createClient().rpc('admin_record_advance', {
                  p_shipment_id: shipmentId,
                  p_method: zero ? 'none' : method,
                  p_external_reference: externalRef || null,
                  p_paid_at: new Date(paidAt).toISOString(),
                  p_idempotency_key: key,
                }),
              () => t('admin.money.done.advance'),
              () => {
                setKey(crypto.randomUUID());
                onDone();
              },
            )
          }
        >
          {t('admin.money.recordAdvance')}
        </PrimaryButton>
      </div>
    </div>
  );
}

/** Driver price, fee, customer total, advance and balance, with what has been paid so far. */
export function MoneySummary({ data, driverPrice }: { data: MoneyData | null; driverPrice: number | null }) {
  const { lang, t } = useT();
  if (!data) return <span className="skeleton block h-40" />;
  const f = data.finance;
  const quote = data.quotes[0];
  const advance = data.payouts.find((p) => p.kind === 'advance');
  const balance = data.payouts.find((p) => p.kind === 'balance');
  const rows: [string, number | null | undefined, boolean?][] = [
    [t('admin.money.driverPrice'), f?.driver_price_santim ?? driverPrice],
    [t('admin.detail.fee'), f?.business_fee_santim],
    [t('admin.money.customerTotal'), f?.customer_total_santim, true],
    [t('admin.detail.advance'), f?.advance_santim],
    [t('admin.money.driverBalance'), f?.driver_balance_santim],
  ];
  return (
    <div className="grid gap-4">
      <dl className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-5">
        {rows.map(([label, value, strong]) => (
          <div key={label} className={`px-3.5 py-3 ${strong ? 'bg-brand-50' : 'bg-surface'}`}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className={`num mt-1 font-semibold ${strong ? 'text-brand-700' : 'text-ink'}`}>{value == null ? '—' : formatSantim(value)}</dd>
          </div>
        ))}
      </dl>
      <Items>
        <Item label={t('admin.detail.quote')}>
          {quote ? (
            <span className="flex flex-wrap items-center gap-2">
              <span className="num font-semibold">{formatSantim(quote.total_santim)}</span>
              <StatusChip status={quote.status}>{t(`admin.money.quoteStatuses.${quote.status}`)}</StatusChip>
              <span className="text-muted">{formatMoment(quote.sent_at, lang)}</span>
            </span>
          ) : null}
        </Item>
        <Item label={t('admin.money.kinds.advance')}>
          {advance
            ? t('admin.money.advanceRecorded', { amount: formatSantim(advance.amount_santim), method: t(`admin.money.methods.${advance.method}`), at: formatMoment(advance.paid_at, lang) }) +
              (advance.external_reference ? ` · ${advance.external_reference}` : '')
            : null}
        </Item>
        <Item label={t('admin.money.kinds.balance')}>
          {balance
            ? t('admin.delivery.settled', { amount: formatSantim(balance.amount_santim), method: t(`admin.money.methods.${balance.method}`), at: formatMoment(balance.paid_at, lang) }) +
              (balance.external_reference ? ` · ${balance.external_reference}` : '')
            : null}
        </Item>
      </Items>
    </div>
  );
}

/** Every payment the customer reported for this booking, newest first, with its proof. */
export function PaymentList({ data }: { data: MoneyData }) {
  const { lang, t } = useT();
  if (data.payments.length === 0) return <p className="text-sm text-muted">{t('admin.detail.noPaymentYet')}</p>;
  return (
    <ul className="grid divide-y divide-line">
      {data.payments.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3 first:pt-0 last:pb-0 text-sm">
          <span className="min-w-0">
            <span className="num block font-semibold text-ink">
              {formatSantim(p.amount_claimed_santim)} · {p.transaction_ref}
            </span>
            <span className="block text-muted">
              {t(`admin.money.methods.${p.method}`)} · {formatDay(p.paid_on, lang)}
              {p.rejection_reason ? ` · “${p.rejection_reason}”` : ''}
            </span>
          </span>
          <span className="flex items-center gap-2">
            {p.proofUrl && (
              <a href={p.proofUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-xs font-semibold text-ink-2 hover:border-line-strong">
                <Icon name="file" size={13} />
                {t('admin.money.proof')}
              </a>
            )}
            <StatusChip status={p.status === 'submitted' ? 'payment_review' : p.status}>{t(`admin.money.paymentStatuses.${p.status}`)}</StatusChip>
          </span>
        </li>
      ))}
    </ul>
  );
}
