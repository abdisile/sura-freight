'use client';

import { fallbackErrorKey, formatSantim } from '@freight/shared';
import { useCallback, useEffect, useState } from 'react';

import { StatusChip } from '@/components/app/ui';
import { Icon } from '@/components/icons';
import { useNow } from '@/lib/clock';
import { formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';

import { inputCls, Item, Items, Labelled, Message, nowLocal, PrimaryButton, SecondaryButton } from './parts';

/*
 * The journey on the staff booking page: the truck's last reported position (with its time and a
 * stale mark; never shown as live when it is old), the journey events, the delivery evidence, and
 * the two staff steps at the end: confirm the delivery (or send it back, D-40) and record the
 * balance payment. Both go through the existing RPCs (confirm_delivery, admin_record_settlement).
 */

type Event = { type: string; note: string | null; at: string };
type Photo = { id: string; url?: string };
type Location = { lat: number; lng: number; accuracy_m: number | null; recorded_at: string };
export type DeliveryData = {
  events: Event[];
  photos: Photo[];
  latest: Location | null;
  positions: number;
  balance: number | null;
  staleAfter: number;
};

async function fetchDelivery(shipmentId: string): Promise<DeliveryData> {
  const supabase = createClient();
  const [events, evidence, latest, count, finance, stale] = await Promise.all([
    supabase.from('journey_events').select('type, note, at').eq('shipment_id', shipmentId).order('at'),
    supabase.from('delivery_evidence').select('id, storage_path').eq('shipment_id', shipmentId).order('created_at'),
    supabase.from('location_updates').select('lat, lng, accuracy_m, recorded_at').eq('shipment_id', shipmentId).order('recorded_at', { ascending: false }).limit(1),
    supabase.from('location_updates').select('id', { count: 'exact', head: true }).eq('shipment_id', shipmentId),
    supabase.from('booking_finance').select('driver_balance_santim').eq('shipment_id', shipmentId).maybeSingle(),
    supabase.from('app_settings').select('value').eq('key', 'tracking.stale_after_s').maybeSingle(),
  ]);
  const error = events.error ?? evidence.error ?? latest.error ?? finance.error;
  if (error) throw error;
  const photos = await Promise.all(
    (evidence.data ?? []).map(async (e) => {
      // A short-lived private link (the delivery-evidence bucket is private).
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
    staleAfter: Number(stale.data?.value ?? 600),
  };
}

/** The journey's data, kept up to date live (positions, events, evidence). */
export function useDelivery(shipmentId: string, enabled: boolean) {
  const [data, setData] = useState<DeliveryData | null>(null);
  const reload = useCallback(() => {
    fetchDelivery(shipmentId).then(setData, () => {});
  }, [shipmentId]);
  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);
  useLiveRefresh(
    enabled
      ? [
          { table: 'journey_events', filter: `shipment_id=eq.${shipmentId}` },
          { table: 'delivery_evidence', filter: `shipment_id=eq.${shipmentId}` },
          { table: 'location_updates', filter: `shipment_id=eq.${shipmentId}` },
        ]
      : null,
    reload,
  );
  return { data, reload };
}

type Outcome = { tone: 'error' | 'success'; text: string } | null;
const KNOWN = ['reason_required', 'invalid_transition', 'already_recorded', 'invalid_method', 'date_future'];

function useRun() {
  const { t } = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Outcome>(null);
  async function run(action: string, call: () => PromiseLike<{ error: { code?: string; hint?: string } | null }>, done: string, onDone: () => void) {
    setBusy(action);
    setMessage(null);
    const { error } = await call();
    setBusy(null);
    if (error) {
      setMessage({
        tone: 'error',
        text: error.code === '42501' ? t('admin.review.errors.notAllowed') : KNOWN.includes(error.hint ?? '') ? t(`admin.delivery.errors.${error.hint}`) : t(fallbackErrorKey(error)),
      });
      return;
    }
    const success = { tone: 'success' as const, text: t(done) };
    setMessage(success);
    setTimeout(() => setMessage((m) => (m === success ? null : m)), 8000);
    onDone();
  }
  return { busy, message, run };
}

/** Confirm the delivery after checking the evidence, or send it back to the driver with a reason. */
export function ConfirmDeliveryForm({ shipmentId, data, recipient, onDone }: { shipmentId: string; data: DeliveryData | null; recipient: string | null; onDone: () => void }) {
  const { t } = useT();
  const [reason, setReason] = useState('');
  const { busy, message, run } = useRun();
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted">{t('admin.delivery.reviewHint')}</p>
      <Evidence data={data} recipient={recipient} />
      <Labelled label={t('admin.delivery.reason')}>
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('admin.delivery.reasonHint')} className={inputCls} />
      </Labelled>
      <Message message={message} />
      <div className="flex flex-wrap gap-2">
        <PrimaryButton
          busy={busy === 'confirm'}
          disabled={!!busy}
          onClick={() => run('confirm', () => createClient().rpc('confirm_delivery', { p_shipment_id: shipmentId, p_decision: 'confirm' }), 'admin.delivery.done.confirmed', onDone)}
        >
          <Icon name="check" size={16} strokeWidth={2.5} />
          {t('admin.delivery.confirm')}
        </PrimaryButton>
        <SecondaryButton
          busy={busy === 'reject'}
          disabled={!!busy}
          onClick={() =>
            run('reject', () => createClient().rpc('confirm_delivery', { p_shipment_id: shipmentId, p_decision: 'reject', p_reason: reason || null }), 'admin.delivery.done.rejected', () => {
              setReason('');
              onDone();
            })
          }
        >
          {t('admin.delivery.sendBack')}
        </SecondaryButton>
      </div>
    </div>
  );
}

/** Record the driver's balance, paid outside the system after the delivery is confirmed. */
export function SettleForm({ shipmentId, balance, onDone }: { shipmentId: string; balance: number; onDone: () => void }) {
  const { t } = useT();
  const zero = balance === 0;
  const [method, setMethod] = useState('bank_transfer');
  const [externalRef, setExternalRef] = useState('');
  const [paidAt, setPaidAt] = useState(nowLocal);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const { busy, message, run } = useRun();
  return (
    <div className="grid gap-4">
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
          busy={busy === 'settle'}
          onClick={() =>
            run(
              'settle',
              () =>
                createClient().rpc('admin_record_settlement', {
                  p_shipment_id: shipmentId,
                  p_method: zero ? 'none' : method,
                  p_external_reference: externalRef || null,
                  p_paid_at: new Date(paidAt).toISOString(),
                  p_idempotency_key: key,
                }),
              'admin.delivery.done.settled',
              () => {
                setKey(crypto.randomUUID());
                onDone();
              },
            )
          }
        >
          {t('admin.delivery.settle')}
        </PrimaryButton>
      </div>
    </div>
  );
}

/** The last reported position (time, accuracy, live or stale) and the journey's events. */
export function Tracking({ data, status }: { data: DeliveryData | null; status: string }) {
  const { lang, t } = useT();
  const now = useNow();
  if (!data) return <span className="skeleton block h-24" />;
  const moving = ['collected', 'in_transit', 'delivery_review'].includes(status);
  const stale = data.latest ? now - new Date(data.latest.recorded_at).getTime() > data.staleAfter * 1000 : false;
  return (
    <div className="grid gap-4">
      <Items>
        <Item label={t('admin.delivery.position')}>
          {data.latest ? (
            <span className="grid gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="num">
                  {data.latest.lat}, {data.latest.lng}
                </span>
                {data.latest.accuracy_m ? <span className="text-muted">±{Math.round(data.latest.accuracy_m)} m</span> : null}
                {moving && (
                  <StatusChip status={stale ? 'pending' : 'approved'} live={!stale}>
                    {t(stale ? 'tracking.stale' : 'tracking.live')}
                  </StatusChip>
                )}
              </span>
              <span className="text-muted">{t('admin.delivery.positionAt', { at: formatMoment(data.latest.recorded_at, lang), count: data.positions })}</span>
              <a
                href={`https://www.openstreetmap.org/?mlat=${data.latest.lat}&mlon=${data.latest.lng}#map=13/${data.latest.lat}/${data.latest.lng}`}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex w-fit items-center gap-1 font-semibold text-brand-600 hover:underline"
              >
                {t('assignment.openMaps')}
                <Icon name="arrowUp" size={13} />
              </a>
            </span>
          ) : (
            <span className="text-muted">{t('tracking.noPositionYet')}</span>
          )}
        </Item>
      </Items>
      {data.events.length > 0 && (
        <ol className="grid gap-2 border-t border-line pt-3 text-sm">
          {data.events.map((e, i) => (
            <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
              <span>
                <span className="font-semibold text-ink">{t(`admin.delivery.events.${e.type}`)}</span>
                {e.note && <span className="text-muted"> · “{e.note}”</span>}
              </span>
              <span className="text-muted">{formatMoment(e.at, lang)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Delivery photos and who received the goods. */
export function Evidence({ data, recipient }: { data: DeliveryData | null; recipient: string | null }) {
  const { t } = useT();
  if (!data) return <span className="skeleton block h-24" />;
  if (!data.photos.length && !recipient) return <p className="text-sm text-muted">{t('admin.detail.noEvidence')}</p>;
  return (
    <div className="grid gap-3">
      {recipient && (
        <p className="text-sm">
          <span className="text-muted">{t('admin.delivery.recipient')}: </span>
          <span className="font-semibold text-ink">{recipient}</span>
        </p>
      )}
      {data.photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {data.photos.map((p) =>
            p.url ? (
              <a key={p.id} href={p.url} target="_blank" rel="noreferrer noopener" className="block overflow-hidden rounded-lg border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived private link */}
                <img src={p.url} alt={t('admin.delivery.evidence')} className="aspect-square w-full object-cover" />
              </a>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}

/** The balance to settle, for the next-step heading. */
export const balanceLabel = (balance: number | null) => (balance == null ? '' : formatSantim(balance));
