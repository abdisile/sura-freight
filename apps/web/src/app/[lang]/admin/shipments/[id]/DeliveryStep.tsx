'use client';

import { fallbackErrorKey, formatSantim } from '@freight/shared';
import { useCallback, useEffect, useState } from 'react';

import { useNow } from '@/lib/clock';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';
import { formatMoment } from '@/lib/format';

type Event = { type: string; note: string | null; at: string };
type Photo = { id: string; url?: string };
type Location = { lat: number; lng: number; accuracy_m: number | null; recorded_at: string };
type DeliveryData = {
  events: Event[];
  photos: Photo[];
  latest: Location | null;
  positions: number;
  balance: number | null;
  payouts: { kind: string; amount_santim: number; method: string; external_reference: string | null; paid_at: string }[];
  staleAfter: number;
};

async function fetchDelivery(shipmentId: string): Promise<DeliveryData> {
  const supabase = createClient();
  const [events, evidence, latest, count, finance, payouts, stale] = await Promise.all([
    supabase.from('journey_events').select('type, note, at').eq('shipment_id', shipmentId).order('at'),
    supabase.from('delivery_evidence').select('id, storage_path').eq('shipment_id', shipmentId).order('created_at'),
    supabase.from('location_updates').select('lat, lng, accuracy_m, recorded_at').eq('shipment_id', shipmentId).order('recorded_at', { ascending: false }).limit(1),
    supabase.from('location_updates').select('id', { count: 'exact', head: true }).eq('shipment_id', shipmentId),
    supabase.from('booking_finance').select('driver_balance_santim').eq('shipment_id', shipmentId).maybeSingle(),
    supabase.from('payouts').select('kind, amount_santim, method, external_reference, paid_at').eq('shipment_id', shipmentId).order('paid_at'),
    supabase.from('app_settings').select('value').eq('key', 'tracking.stale_after_s').maybeSingle(),
  ]);
  const error = events.error ?? evidence.error ?? latest.error ?? finance.error ?? payouts.error;
  if (error) throw error;
  const photos = await Promise.all(
    (evidence.data ?? []).map(async (e) => {
      const { data } = await supabase.storage.from('delivery-evidence').createSignedUrl(e.storage_path as string, 300);
      return { id: e.id as string, url: data?.signedUrl };
    }),
  );
  return {
    events: (events.data ?? []) as Event[],
    photos,
    latest: ((latest.data ?? [])[0] as Location) ?? null,
    positions: count.count ?? 0,
    balance: (finance.data?.driver_balance_santim as number) ?? null,
    payouts: (payouts.data ?? []) as DeliveryData['payouts'],
    staleAfter: Number(stale.data?.value ?? 600),
  };
}

const nowLocal = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Staff: journey, live position, delivery review (D-40: an operator confirms) and settlement. Live. */
export function DeliveryStep({ shipmentId, status, recipient }: { shipmentId: string; status: string; recipient: string | null }) {
  const { lang, t } = useT();
  const [data, setData] = useState<DeliveryData | null>(null);
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('bank_transfer');
  const [externalRef, setExternalRef] = useState('');
  const [paidAt, setPaidAt] = useState(nowLocal);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [settleKey, setSettleKey] = useState(() => crypto.randomUUID());
  // Current time, updated every minute, so "stale" switches on without a new position.
  const now = useNow();

  const reload = useCallback(() => {
    fetchDelivery(shipmentId).then(setData, () => {});
  }, [shipmentId]);
  useEffect(() => {
    fetchDelivery(shipmentId).then(setData, () => {});
  }, [shipmentId, status]);
  useLiveRefresh(
    [
      { table: 'journey_events', filter: `shipment_id=eq.${shipmentId}` },
      { table: 'delivery_evidence', filter: `shipment_id=eq.${shipmentId}` },
      { table: 'location_updates', filter: `shipment_id=eq.${shipmentId}` },
      { table: 'payouts', filter: `shipment_id=eq.${shipmentId}` },
    ],
    reload,
  );

  if (!data) return <p className="text-sm text-muted">…</p>;
  const supabase = createClient();
  const moment = (iso: string) => formatMoment(iso, lang);
  const stale = data.latest ? now - new Date(data.latest.recorded_at).getTime() > data.staleAfter * 1000 : false;
  const balancePayout = data.payouts.find((p) => p.kind === 'balance');

  async function run(action: string, call: () => PromiseLike<{ error: { code?: string; hint?: string } | null }>, done: string) {
    setBusy(action);
    setMessage(null);
    const { error } = await call();
    setBusy(null);
    if (error) {
      const known = ['reason_required', 'invalid_transition', 'already_recorded', 'invalid_method', 'date_future'];
      setMessage({
        tone: 'error',
        text: error.code === '42501' ? t('admin.review.errors.notAllowed') : known.includes(error.hint ?? '') ? t(`admin.delivery.errors.${error.hint}`) : t(fallbackErrorKey(error)),
      });
      return;
    }
    const success = { tone: 'success' as const, text: t(done) };
    setMessage(success);
    setTimeout(() => setMessage((m) => (m === success ? null : m)), 8000);
    setSettleKey(crypto.randomUUID());
    reload();
  }

  return (
    <div className="grid gap-5">
      {['collected', 'in_transit', 'delivery_review'].includes(status) && (
        <div className="grid gap-1 text-sm">
          <h3 className="font-display text-base font-bold">{t('admin.delivery.position')}</h3>
          {data.latest ? (
            <>
              <p>
                <span className="tabular-nums">
                  {data.latest.lat}, {data.latest.lng}
                </span>
                {data.latest.accuracy_m ? <span className="text-muted"> · ±{Math.round(data.latest.accuracy_m)} m</span> : null}
                <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${stale ? 'border border-danger/50 text-danger' : 'bg-brand-600 text-white'}`}>
                  {t(stale ? 'tracking.stale' : 'tracking.live')}
                </span>
              </p>
              <p className="text-muted">{t('admin.delivery.positionAt', { at: moment(data.latest.recorded_at), count: data.positions })}</p>
            </>
          ) : (
            <p className="text-muted">{t('tracking.noPositionYet')}</p>
          )}
        </div>
      )}

      {data.events.length > 0 && (
        <ol className="grid gap-1.5 text-sm">
          {data.events.map((e, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2">
              <span>
                <span className="font-semibold">{t(`admin.delivery.events.${e.type}`)}</span>
                {e.note && <span className="text-muted"> · “{e.note}”</span>}
              </span>
              <span className="text-muted">{moment(e.at)}</span>
            </li>
          ))}
        </ol>
      )}

      {(data.photos.length > 0 || recipient) && (
        <div className="grid gap-3">
          <h3 className="font-display text-base font-bold">{t('admin.delivery.evidence')}</h3>
          {recipient && (
            <p className="text-sm">
              <span className="text-muted">{t('admin.delivery.recipient')}: </span>
              {recipient}
            </p>
          )}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {data.photos.map((p) =>
              p.url ? (
                <a key={p.id} href={p.url} target="_blank" rel="noreferrer noopener" className="block overflow-hidden rounded-xl border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element -- short-lived private link */}
                  <img src={p.url} alt={t('admin.delivery.evidence')} className="aspect-square w-full object-cover" />
                </a>
              ) : null,
            )}
          </div>
        </div>
      )}

      {status === 'delivery_review' && (
        <div className="grid gap-3">
          <p className="text-sm text-muted">{t('admin.delivery.reviewHint')}</p>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('admin.delivery.reasonHint')}
            aria-label={t('admin.delivery.reason')}
            className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 placeholder:text-muted"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!!busy}
              onClick={() => run('confirm', () => supabase.rpc('confirm_delivery', { p_shipment_id: shipmentId, p_decision: 'confirm' }), 'admin.delivery.done.confirmed')}
              className="rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy === 'confirm' ? '…' : t('admin.delivery.confirm')}
            </button>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => run('reject', () => supabase.rpc('confirm_delivery', { p_shipment_id: shipmentId, p_decision: 'reject', p_reason: reason || null }), 'admin.delivery.done.rejected')}
              className="rounded-full border border-line px-5 py-2 text-sm font-semibold hover:bg-brand-50 disabled:opacity-50"
            >
              {t('admin.delivery.sendBack')}
            </button>
          </div>
        </div>
      )}

      {status === 'delivered' && data.balance != null && !balancePayout && (
        <div className="grid gap-4">
          <h3 className="font-display text-base font-bold">{t('admin.delivery.settleTitle', { amount: formatSantim(data.balance) })}</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1.5 text-sm">
              <span className="text-muted">{t('admin.money.method')}</span>
              <select
                value={data.balance === 0 ? 'none' : method}
                disabled={data.balance === 0}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
              >
                {(data.balance === 0 ? ['none'] : ['bank_transfer', 'mobile_money', 'cash']).map((m) => (
                  <option key={m} value={m}>
                    {t(`admin.money.methods.${m}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="text-muted">{t('admin.money.externalRef')}</span>
              <input value={externalRef} onChange={(e) => setExternalRef(e.target.value)} className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15" />
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="text-muted">{t('admin.money.paidAt')}</span>
              <input type="datetime-local" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15" />
            </label>
          </div>
          <div>
            <button
              type="button"
              disabled={!!busy}
              onClick={() =>
                run(
                  'settle',
                  () =>
                    supabase.rpc('admin_record_settlement', {
                      p_shipment_id: shipmentId,
                      p_method: data.balance === 0 ? 'none' : method,
                      p_external_reference: externalRef || null,
                      p_paid_at: new Date(paidAt).toISOString(),
                      p_idempotency_key: settleKey,
                    }),
                  'admin.delivery.done.settled',
                )
              }
              className="rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy === 'settle' ? '…' : t('admin.delivery.settle')}
            </button>
          </div>
        </div>
      )}

      {balancePayout && (
        <p className="rounded-xl border border-danger/40 bg-danger-100 p-3 text-sm">
          {t('admin.delivery.settled', { amount: formatSantim(balancePayout.amount_santim), method: t(`admin.money.methods.${balancePayout.method}`), at: moment(balancePayout.paid_at) })}
          {balancePayout.external_reference ? ` · ${balancePayout.external_reference}` : ''}
        </p>
      )}

      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={`text-sm ${message.tone === 'error' ? 'text-danger' : ''}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
