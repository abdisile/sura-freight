'use client';

import { fieldErrors, formatSantim, PAYMENT_METHODS, paymentSchema } from '@freight/shared';
import { acceptQuote, loadBooking, loadMoney, submitPayment, type BookingDetail as Booking, type CustomerPayment, type PaymentAccount, type Quote } from '@freight/shared/api';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { Button, Card, Chips, Field, Line, Loading, Notice, Pill } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { formatDay, formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';
import { uploadFile, UploadError } from '@/lib/upload';

const PAID = ['paid', 'advance_paid', 'collected', 'in_transit', 'delivery_review', 'delivered', 'settled'];
const TRACKED = ['collected', 'in_transit', 'delivery_review'];
type Money = { quote: Quote | null; accounts: PaymentAccount[]; payments: CustomerPayment[] };

const todayIso = () => new Date().toISOString().slice(0, 10);

/** Customer website: one booking with its status, price, payment and live position. */
export function BookingDetail() {
  const { id } = useParams<{ id: string }>();
  const { lang, t } = useT();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [money, setMoney] = useState<Money | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    Promise.all([loadBooking(id), loadMoney(id)]).then(
      ([b, m]) => {
        setBooking(b);
        setMoney(m);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(
    [
      { table: 'shipments', filter: `id=eq.${id}` },
      { table: 'quotes', filter: `shipment_id=eq.${id}` },
      { table: 'shipment_files', filter: `shipment_id=eq.${id}` },
    ],
    load,
  );

  return (
    <UserShell role="customer" active="/customer" path={`/customer/bookings/${id}`} title={booking?.reference}>
      <Link href={`/${lang}/customer`} className="mb-4 inline-block text-sm text-muted hover:text-current">
        ← {t('nav.customer.bookings')}
      </Link>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!booking && !failed && <Loading />}
      {booking && money && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="grid content-start gap-5">
            <Card
              title={
                <span className="flex items-center justify-between gap-3">
                  {t('booking.statusTitle')} <Pill strong={['quoted', 'awaiting_payment', 'delivered', 'settled'].includes(booking.status)}>{t(`booking.status.${booking.status}`)}</Pill>
                </span>
              }
            >
              <p className="text-muted">{t(`booking.statusBody.${booking.status}`)}</p>
              <ol className="grid gap-2">
                {booking.timeline.map((e, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${i === booking.timeline.length - 1 ? 'bg-coral' : 'bg-muted'}`} />
                      {t(`booking.status.${e.status}`)}
                    </span>
                    <span className="text-muted">{formatMoment(e.at, lang)}</span>
                  </li>
                ))}
              </ol>
            </Card>
            {TRACKED.includes(booking.status) && <Tracking shipmentId={id} lastLocationAt={booking.last_location_at} />}
            <MoneyCard booking={booking} money={money} onChanged={load} />
          </div>
          <div className="grid content-start gap-5">
            <Card title={t('request.steps.goods')}>
              <p>{booking.goods_description}</p>
              <Line label={t('request.goods.category')} value={t(`cargo.${booking.cargo_category}`)} />
              <Line label={t('request.goods.weight')} value={`${Number(booking.weight_kg).toLocaleString()} kg`} />
              <Line label={t('request.goods.quantity')} value={String(booking.quantity)} />
              {booking.length_cm && <Line label={t('admin.shipments.size')} value={`${booking.length_cm} × ${booking.width_cm} × ${booking.height_cm} cm`} />}
              <Line label={t('request.goods.photosShort', { count: booking.photos })} value={t('booking.receipts', { count: booking.receipts })} />
            </Card>
            <Card title={t('booking.route')}>
              <p className="font-semibold">
                {booking.pickup_city}, {t(`region.${booking.pickup_region}`)}
              </p>
              {booking.pickup_directions && <p className="text-sm text-muted">{booking.pickup_directions}</p>}
              <p className="font-semibold">
                → {booking.delivery_city}, {t(`region.${booking.delivery_region}`)}
              </p>
              {booking.delivery_directions && <p className="text-sm text-muted">{booking.delivery_directions}</p>}
              {booking.coords_missing && <p className="text-sm text-muted">{t('booking.coordsMissing')}</p>}
            </Card>
            <Card title={t('request.steps.schedule')}>
              <p>
                {formatDay(booking.preferred_collection_date, lang)} · {t(`request.windows.${booking.preferred_window}`)}
              </p>
              {booking.handling_notes && <p className="text-sm text-muted">{booking.handling_notes}</p>}
              <p className="text-sm text-muted">{t('request.schedule.noGuarantee')}</p>
            </Card>
          </div>
        </div>
      )}
    </UserShell>
  );
}

function Tracking({ shipmentId, lastLocationAt }: { shipmentId: string; lastLocationAt: string | null }) {
  const { lang, t } = useT();
  const [position, setPosition] = useState<{ lat: number; lng: number; accuracy_m: number | null; recorded_at: string; is_stale: boolean } | null | undefined>(undefined);
  useEffect(() => {
    createClient()
      .rpc('shipment_latest_location', { p_shipment_id: shipmentId })
      .then(({ data }) => setPosition((data ?? [])[0] ?? null));
  }, [shipmentId, lastLocationAt]);
  if (position === undefined) return null;
  return (
    <Card
      title={
        <span className="flex items-center justify-between gap-3">
          {t('tracking.customerTitle')}
          {position && <Pill strong={!position.is_stale}>{t(position.is_stale ? 'tracking.stale' : 'tracking.live')}</Pill>}
        </span>
      }
    >
      {position ? (
        <>
          <p className="font-semibold">{formatMoment(position.recorded_at, lang)}</p>
          <p className="text-sm tabular-nums text-muted">
            {position.lat}, {position.lng}
            {position.accuracy_m ? ` · ±${Math.round(position.accuracy_m)} m` : ''}
          </p>
          {position.is_stale && <p className="text-sm text-coral">{t('tracking.staleBody')}</p>}
          <a
            href={`https://www.openstreetmap.org/?mlat=${position.lat}&mlon=${position.lng}#map=13/${position.lat}/${position.lng}`}
            target="_blank"
            rel="noreferrer noopener"
            className="text-sm font-semibold text-coral underline-offset-2 hover:underline"
          >
            {t('assignment.openMaps')}
          </a>
        </>
      ) : (
        <p className="text-muted">{t('tracking.noPositionYet')}</p>
      )}
    </Card>
  );
}

function MoneyCard({ booking, money, onChanged }: { booking: Booking; money: Money; onChanged: () => void }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { quote, payments } = money;
  const latest = payments[0];

  if (booking.status === 'quoted' && quote) {
    return (
      <Card title={t('money.yourPrice')}>
        <p className="font-display text-4xl font-bold">{formatSantim(quote.total_santim)}</p>
        <p className="text-sm text-muted">{t('money.includes')}</p>
        {message && <Notice tone="error">{t(message)}</Notice>}
        <Button
          busy={busy}
          onClick={async () => {
            setBusy(true);
            const error = await acceptQuote(quote.id);
            setBusy(false);
            setMessage(error);
            if (!error) onChanged();
          }}
        >
          {t('money.accept')}
        </Button>
        <p className="text-sm text-muted">{t('money.questions')}</p>
      </Card>
    );
  }
  if (booking.status === 'awaiting_payment' && quote) {
    return <PaymentForm booking={booking} quote={quote} accounts={money.accounts} rejected={latest?.status === 'rejected' ? latest : null} onDone={onChanged} />;
  }
  if (booking.status === 'payment_review' && latest) {
    return (
      <Card title={t('money.checking')}>
        <p className="text-sm">{t('money.submittedLine', { amount: formatSantim(latest.amount_claimed_santim), ref: latest.transaction_ref, date: latest.paid_on })}</p>
        <p className="text-sm text-muted">{t('money.checkingBody')}</p>
      </Card>
    );
  }
  if (PAID.includes(booking.status) && quote) {
    return (
      <Card title={t('money.paid')}>
        <p className="text-sm text-muted">{t('money.paidBody', { amount: formatSantim(quote.total_santim) })}</p>
      </Card>
    );
  }
  return null;
}

function PaymentForm({ booking, quote, accounts, rejected, onDone }: { booking: Booking; quote: Quote; accounts: PaymentAccount[]; rejected: CustomerPayment | null; onDone: () => void }) {
  const { lang, t } = useT();
  const [form, setForm] = useState({ method: '', accountId: '', transactionRef: '', amount: (quote.total_santim / 100).toFixed(2), paidOn: todayIso() });
  const [proof, setProof] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // One key per payment attempt: a retried submission cannot create a second payment.
  const [key] = useState(() => crypto.randomUUID());
  const set = (k: keyof typeof form, v: string) => {
    setForm((f) => ({ ...f, [k]: v, ...(k === 'method' ? { accountId: '' } : {}) }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[k];
      return next;
    });
  };

  async function submit() {
    const parsed = paymentSchema(todayIso()).safeParse(form);
    const next = parsed.success ? {} : fieldErrors(parsed.error);
    if (!proof) next.proof = 'money.errors.proofRequired';
    setErrors(next);
    if (!parsed.success || !proof) return;
    setBusy(true);
    setMessage(null);
    try {
      const proofId = await uploadFile('payment-proofs', booking.id, proof);
      const error = await submitPayment(booking.id, {
        method: parsed.data.method,
        payment_account_id: parsed.data.accountId,
        transaction_ref: parsed.data.transactionRef,
        amount_santim: parsed.data.amount,
        paid_on: parsed.data.paidOn,
        proof_id: proofId,
        idempotency_key: key,
      });
      if (error) setMessage(error);
      else onDone();
    } catch (err) {
      setMessage(err instanceof UploadError ? err.key : 'upload.errors.failed');
    } finally {
      setBusy(false);
    }
  }

  const err = (k: string) => (errors[k] ? t(errors[k]) : null);
  return (
    <>
      {rejected && <Notice tone="error">{t('money.rejected', { reason: rejected.rejection_reason ?? '' })}</Notice>}
      <Card title={t('money.howToPay')}>
        <Line label={t('money.amount')} value={formatSantim(quote.total_santim)} strong />
        <Line label={t('money.reference')} value={<span className="select-all tabular-nums">{booking.reference}</span>} strong />
        <p className="text-sm font-semibold text-coral">{t('money.useReference')}</p>
        {accounts.map((a) => (
          <div key={a.id} className="border-t border-line pt-3 text-sm">
            <p className="text-muted">{t(`money.methods.${a.method}`)}</p>
            <p className="font-semibold">{a.provider}</p>
            <p className="select-all">
              {a.account_name} · {a.account_number}
            </p>
            <p className="text-muted">{a.instructions[lang] ?? a.instructions.en}</p>
          </div>
        ))}
      </Card>
      <Card title={t('money.iPaid')}>
        <Chips label={t('money.method')} options={PAYMENT_METHODS.map((m) => ({ value: m, label: t(`money.methods.${m}`) }))} value={form.method ? [form.method] : []} onChange={(v) => set('method', v[0] ?? '')} error={err('method')} />
        {form.method && (
          <Chips
            label={t('money.paidTo')}
            options={accounts.filter((a) => a.method === form.method).map((a) => ({ value: a.id, label: a.provider }))}
            value={form.accountId ? [form.accountId] : []}
            onChange={(v) => set('accountId', v[0] ?? '')}
          />
        )}
        <Field label={t('money.txnRef')} hint={t('money.txnRefHint')} value={form.transactionRef} onChange={(e) => set('transactionRef', e.target.value)} error={err('transactionRef')} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('money.amountPaid')} inputMode="decimal" value={form.amount} onChange={(e) => set('amount', e.target.value)} error={err('amount')} />
          <Field label={t('money.paidOn')} type="date" max={todayIso()} value={form.paidOn} onChange={(e) => set('paidOn', e.target.value)} error={err('paidOn')} />
        </div>
        <label className="grid gap-1.5">
          <span className="text-sm font-semibold">{t('money.proof')}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => {
              setProof(e.target.files?.[0] ?? null);
              setErrors((prev) => {
                const next = { ...prev };
                delete next.proof;
                return next;
              });
            }}
            className="text-sm file:mr-3 file:rounded-full file:border-0 file:bg-foreground/[0.08] file:px-4 file:py-2 file:font-semibold"
          />
          {err('proof') && <span className="text-sm text-coral">{err('proof')}</span>}
        </label>
        {message && <Notice tone="error">{t(message)}</Notice>}
        <Button busy={busy} onClick={submit}>
          {t('money.send')}
        </Button>
        <p className="text-sm text-muted">{t('money.notPaidYet')}</p>
      </Card>
    </>
  );
}
