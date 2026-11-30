'use client';

import { BOOKING_STATUSES, fieldErrors, formatSantim, PAYMENT_METHODS, paymentSchema, type BookingStatus } from '@freight/shared';
import { acceptQuote, loadBooking, loadMoney, submitPayment, type BookingDetail as Booking, type CustomerPayment, type PaymentAccount, type Quote } from '@freight/shared/api';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { Button, Card, Chips, Field, fileInputClass, Line, Loading, Notice, StatusChip, Stepper } from '@/components/app/ui';
import { PageHero, UserShell } from '@/components/app/UserShell';
import { Icon, type IconName } from '@/components/icons';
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
  const [showAll, setShowAll] = useState(false);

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

  // The lifecycle as a stepper; times come from the booking's own history.
  const reached = new Map((booking?.timeline ?? []).map((e) => [e.status, e.at]));
  const steps = BOOKING_STATUSES.filter((s) => s !== 'settled');
  const current = booking ? (booking.status === 'settled' ? steps.length : steps.indexOf(booking.status as (typeof steps)[number])) : -1;
  const percent = booking ? Math.round(((Math.min(current, steps.length - 1) + 1) / steps.length) * 100) : 0;

  return (
    <UserShell
      role="customer"
      active="/customer"
      path={`/customer/bookings/${id}`}
      back={{ href: '/customer', label: t('nav.customer.bookings') }}
      crumb={booking?.reference}
      hero={
        booking ? (
          <PageHero
            eyebrow={<span className="num">{booking.reference}</span>}
            title={
              <>
                {booking.pickup_city} <span className="text-sun">→</span> {booking.delivery_city}
              </>
            }
            body={t(`booking.statusBody.${booking.status}`)}
          >
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-[#1640b8]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-500" />
              </span>
              {t(`booking.status.${booking.status}`)}
            </span>
            <span className="flex min-w-48 flex-1 items-center gap-3 text-sm font-semibold text-white/85">
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/20">
                <span className="block h-full rounded-full bg-sun transition-[width] duration-700" style={{ width: `${percent}%` }} />
              </span>
              <span className="num">{percent}%</span>
            </span>
          </PageHero>
        ) : undefined
      }
    >
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!booking && !failed && <Loading rows={4} />}
      {booking && money && (
        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="grid content-start gap-5">
            <Card title={<TitleWithIcon icon="activity">{t('booking.statusTitle')}</TitleWithIcon>} action={<StatusChip status={booking.status}>{t(`booking.status.${booking.status}`)}</StatusChip>}>
              <Milestones status={booking.status} />
              <button
                type="button"
                aria-expanded={showAll}
                aria-controls="booking-steps"
                onClick={() => setShowAll((v) => !v)}
                className="mx-auto mt-1 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50 active:scale-95"
              >
                {t(showAll ? 'web.booking.hideSteps' : 'web.booking.showSteps')}
                <Icon name="chevronDown" size={16} className={`transition-transform duration-300 ${showAll ? 'rotate-180' : ''}`} />
              </button>
              {showAll && (
                <div id="booking-steps" className="animate-rise border-t border-line pt-4">
                  <Stepper
                    steps={steps.map((s, i) => ({
                      label: t(`booking.status.${s}`),
                      detail: reached.has(s) ? formatMoment(reached.get(s)!, lang) : undefined,
                      state: i < current ? 'done' : i === current ? 'current' : 'todo',
                    }))}
                  />
                </div>
              )}
            </Card>
            {TRACKED.includes(booking.status) && <Tracking shipmentId={id} lastLocationAt={booking.last_location_at} />}
            <MoneyCard booking={booking} money={money} onChanged={load} />
          </div>
          <div className="grid content-start gap-5">
            <Card title={<TitleWithIcon icon="package">{t('request.steps.goods')}</TitleWithIcon>}>
              <p className="font-medium text-ink">{booking.goods_description}</p>
              <Line label={t('request.goods.category')} value={t(`cargo.${booking.cargo_category}`)} />
              <Line label={t('request.goods.weight')} value={`${Number(booking.weight_kg).toLocaleString()} kg`} />
              <Line label={t('request.goods.quantity')} value={String(booking.quantity)} />
              {booking.length_cm && <Line label={t('admin.shipments.size')} value={`${booking.length_cm} × ${booking.width_cm} × ${booking.height_cm} cm`} />}
              <Line label={t('request.goods.photosShort', { count: booking.photos })} value={t('booking.receipts', { count: booking.receipts })} />
            </Card>
            <Card title={<TitleWithIcon icon="route">{t('booking.route')}</TitleWithIcon>}>
              <ol className="relative grid gap-4 pl-7">
                <li className="relative">
                  <span aria-hidden className="absolute -left-[19px] top-6 h-[calc(100%-0.5rem)] border-l-2 border-dashed border-brand-200" />
                  <span aria-hidden className="absolute -left-7 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-primary ring-4 ring-brand-50">
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                  </span>
                  <p className="font-semibold text-ink">
                    {booking.pickup_city}, {t(`region.${booking.pickup_region}`)}
                  </p>
                  {booking.pickup_directions && <p className="text-sm text-muted">{booking.pickup_directions}</p>}
                </li>
                <li className="relative">
                  <span aria-hidden className="absolute -left-7 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-sun text-[#451a03] ring-4 ring-sun-100">
                    <Icon name="pin" size={11} strokeWidth={3} />
                  </span>
                  <p className="font-semibold text-ink">
                    {booking.delivery_city}, {t(`region.${booking.delivery_region}`)}
                  </p>
                  {booking.delivery_directions && <p className="text-sm text-muted">{booking.delivery_directions}</p>}
                </li>
              </ol>
              {booking.coords_missing && <p className="text-sm text-muted">{t('booking.coordsMissing')}</p>}
            </Card>
            <Card title={<TitleWithIcon icon="clock">{t('request.steps.schedule')}</TitleWithIcon>}>
              <p className="font-semibold text-ink">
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

/** A card title with a small icon chip. */
const MILESTONES: { key: 'booked' | 'paid' | 'onTheWay' | 'delivered'; icon: IconName; from: BookingStatus }[] = [
  { key: 'booked', icon: 'file', from: 'submitted' },
  { key: 'paid', icon: 'card', from: 'paid' },
  { key: 'onTheWay', icon: 'truck', from: 'collected' },
  { key: 'delivered', icon: 'checkCircle', from: 'delivered' },
];

/** Four milestones at a glance, as in the app: booked, paid, on the way, delivered. The current one pulses. */
function Milestones({ status }: { status: BookingStatus }) {
  const { t } = useT();
  const at = BOOKING_STATUSES.indexOf(status);
  const reached = MILESTONES.map((m) => at >= BOOKING_STATUSES.indexOf(m.from));
  const current = reached.lastIndexOf(true);
  const finished = status === 'delivered' || status === 'settled';
  return (
    <ol className="grid grid-cols-4 pt-1" aria-label={t('booking.statusTitle')}>
      {MILESTONES.map((m, i) => {
        const done = reached[i];
        const isCurrent = i === current && !finished;
        return (
          <li key={m.key} aria-current={isCurrent ? 'step' : undefined} className="flex flex-col items-center gap-2 text-center">
            <span className="flex w-full items-center">
              <span className={`h-[3px] flex-1 rounded-full transition-colors duration-700 ${i === 0 ? 'opacity-0' : done ? 'bg-primary' : 'bg-line'}`} />
              <span
                className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 transition-colors duration-500 ${
                  done ? 'border-brand-600 bg-primary text-white shadow-[0_8px_18px_-8px_rgb(var(--glow)/0.9)]' : 'border-line bg-surface text-muted'
                }`}
              >
                {isCurrent ? (
                  <>
                    <span className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-500/50" aria-hidden />
                    <span className="relative h-3 w-3 rounded-full bg-white" aria-hidden />
                  </>
                ) : (
                  <Icon name={done ? 'check' : m.icon} size={18} strokeWidth={done ? 3 : 2} />
                )}
              </span>
              <span className={`h-[3px] flex-1 rounded-full transition-colors duration-700 ${i === MILESTONES.length - 1 ? 'opacity-0' : reached[i + 1] ? 'bg-primary' : 'bg-line'}`} />
            </span>
            <span className={`text-xs leading-tight sm:text-sm ${done ? 'font-semibold text-ink' : 'text-muted'}`}>{t(`web.booking.milestones.${m.key}`)}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function TitleWithIcon({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
        <Icon name={icon} size={18} />
      </span>
      {children}
    </span>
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
      title={<TitleWithIcon icon="pin">{t('tracking.customerTitle')}</TitleWithIcon>}
      action={
        position ? (
          <StatusChip status={position.is_stale ? 'pending' : 'approved'} live={!position.is_stale}>
            {t(position.is_stale ? 'tracking.stale' : 'tracking.live')}
          </StatusChip>
        ) : undefined
      }
    >
      {position ? (
        <>
          <div className="relative h-28 overflow-hidden rounded-2xl bg-brand-50" aria-hidden>
            <svg viewBox="0 0 300 110" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              <path d="M0 78h300M0 34h300M90 0v110M210 0v110" stroke="currentColor" className="text-brand-100" strokeWidth="8" />
              <path d="M20 92C80 88 100 30 160 38s90 22 120-18" fill="none" stroke="currentColor" className="animate-dash text-brand-500" strokeWidth="3" strokeDasharray="6 7" strokeLinecap="round" />
            </svg>
            <span className="absolute left-1/2 top-1/3 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full bg-primary text-white ring-4 ring-white">
              {!position.is_stale && <span className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-500/40" />}
              <Icon name="truck" size={17} />
            </span>
          </div>
          <p className="font-semibold text-ink">{formatMoment(position.recorded_at, lang)}</p>
          <p className="num text-sm text-muted">
            {position.lat}, {position.lng}
            {position.accuracy_m ? ` · ±${Math.round(position.accuracy_m)} m` : ''}
          </p>
          {position.is_stale && <Notice tone="info">{t('tracking.staleBody')}</Notice>}
          <a
            href={`https://www.openstreetmap.org/?mlat=${position.lat}&mlon=${position.lng}#map=13/${position.lat}/${position.lng}`}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-brand-600 underline-offset-2 hover:underline"
          >
            {t('assignment.openMaps')}
            <Icon name="arrowUp" size={14} />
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
      <Card title={<TitleWithIcon icon="card">{t('money.yourPrice')}</TitleWithIcon>}>
        <div className="bg-hero hero-circles relative overflow-hidden rounded-2xl p-5">
          <p className="num text-4xl font-bold text-white">{formatSantim(quote.total_santim)}</p>
          <p className="mt-1 text-sm text-white/85">{t('money.includes')}</p>
        </div>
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
      <Card title={<TitleWithIcon icon="clock">{t('money.checking')}</TitleWithIcon>}>
        <p className="text-sm">{t('money.submittedLine', { amount: formatSantim(latest.amount_claimed_santim), ref: latest.transaction_ref, date: latest.paid_on })}</p>
        <p className="text-sm text-muted">{t('money.checkingBody')}</p>
      </Card>
    );
  }
  if (PAID.includes(booking.status) && quote) {
    return (
      <Card title={<TitleWithIcon icon="checkCircle">{t('money.paid')}</TitleWithIcon>}>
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
      <Card title={<TitleWithIcon icon="wallet">{t('money.howToPay')}</TitleWithIcon>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-semibold text-muted">{t('money.amount')}</p>
            <p className="num mt-1 text-2xl font-bold text-brand-700">{formatSantim(quote.total_santim)}</p>
          </div>
          <div className="rounded-2xl bg-sun-100 p-4">
            <p className="text-xs font-semibold text-muted">{t('money.reference')}</p>
            <p className="num mt-1 select-all text-2xl font-bold text-ink">{booking.reference}</p>
          </div>
        </div>
        <p className="text-sm font-semibold text-ink-2">{t('money.useReference')}</p>
        <div className="grid gap-3">
          {accounts.map((a) => (
            <div key={a.id} className="flex gap-3 rounded-2xl border border-line p-4 text-sm">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <Icon name={a.method === 'mobile_money' ? 'phone' : 'card'} size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted">{t(`money.methods.${a.method}`)}</p>
                <p className="font-semibold text-ink">{a.provider}</p>
                <p className="num select-all text-ink-2">
                  {a.account_name} · {a.account_number}
                </p>
                <p className="mt-1 text-muted">{a.instructions[lang] ?? a.instructions.en}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card title={<TitleWithIcon icon="card">{t('money.iPaid')}</TitleWithIcon>}>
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
          <span className="text-sm font-semibold text-ink-2">{t('money.proof')}</span>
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
            className={fileInputClass}
          />
          {err('proof') && <span className="text-sm font-medium text-danger">{err('proof')}</span>}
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
