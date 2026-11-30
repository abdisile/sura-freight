'use client';

import { formatSantim } from '@freight/shared';
import { journeyAction, loadAssignment, receiptPath, type AssignmentDetails, type MyAssignment } from '@freight/shared/api';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { Button, Card, Field, fileInputClass, Line, Loading, Notice, Stepper, TextArea } from '@/components/app/ui';
import { PageHero, UserShell } from '@/components/app/UserShell';
import { Icon } from '@/components/icons';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { SUPABASE_URL } from '@/lib/supabase/env';
import { uploadFile, UploadError } from '@/lib/upload';
import { useUserSession } from '@/lib/user-session';

const STEPS = ['advance_paid', 'collected', 'in_transit', 'delivered', 'settled'] as const;
const stepIndex = (s: string) => (s === 'delivery_review' ? 2.5 : STEPS.indexOf(s as (typeof STEPS)[number]));

/**
 * Driver website: one assigned job. Collection and delivery can be done here; starting the
 * journey happens in the phone app, which shares the truck's real position during the trip.
 */
export function AssignmentDetail() {
  const { id } = useParams<{ id: string }>();
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' ? session.userId : null;
  const [data, setData] = useState<{ details: AssignmentDetails; money: MyAssignment['money']; photos: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [recipient, setRecipient] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(() => {
    loadAssignment(id).then(
      (d) => {
        setData(d);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(
    userId
      ? [
          { table: 'assignments', filter: `id=eq.${id}` },
          { table: 'journey_events', filter: `assignment_id=eq.${id}` },
          { table: 'delivery_evidence', filter: `assignment_id=eq.${id}` },
          { table: 'payouts', filter: `driver_id=eq.${userId}` },
        ]
      : null,
    load,
  );

  async function act(action: 'driver_confirm_collection' | 'driver_submit_delivery', extra = {}) {
    setBusy(action);
    setMessage(await journeyAction(action, id, extra));
    setBusy(null);
    load();
  }
  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setBusy('photo');
    setMessage(null);
    try {
      for (const file of Array.from(files)) await uploadFile('delivery-evidence', id, file);
    } catch (err) {
      setMessage(err instanceof UploadError ? err.key : 'upload.errors.failed');
    }
    setBusy(null);
    load();
  }
  async function openReceipt(fileId: string) {
    const path = await receiptPath(fileId);
    if (path) window.open(`${SUPABASE_URL.replace(/\/+$/, '')}${path}`, '_blank', 'noopener');
    else setMessage('admin.review.errors.viewFailed');
  }

  const d = data?.details;
  return (
    <UserShell
      role="driver"
      active="/driver/deliveries"
      path={`/driver/deliveries/${id}`}
      back={{ href: '/driver/deliveries', label: t('nav.driver.deliveries') }}
      crumb={d?.job_code}
      title={d ? undefined : t('assignment.title')}
      hero={
        d ? (
          <PageHero
            eyebrow={<span className="num">{d.job_code}</span>}
            title={
              <>
                {d.pickup.city} <span className="text-sun">→</span> {d.delivery.city}
              </>
            }
            body={t(`assignment.statusBody.${d.status}`) === `assignment.statusBody.${d.status}` ? t('assignment.statusBody.waiting') : t(`assignment.statusBody.${d.status}`)}
          />
        ) : undefined
      }
    >
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!data && !failed && <Loading />}
      {d && data && (
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <div className="grid content-start gap-5">
            <Card title={t('assignment.title')}>
              <Stepper
                steps={STEPS.map((step, i) => ({
                  label: t(`assignment.steps.${step}`),
                  state: stepIndex(d.status) >= i ? 'done' : i === Math.floor(stepIndex(d.status)) + 1 ? 'current' : 'todo',
                }))}
              />
              {d.status === 'advance_paid' && (
                <Button busy={busy === 'driver_confirm_collection'} onClick={() => act('driver_confirm_collection')}>
                  {t('assignment.confirmCollection')}
                </Button>
              )}
              {d.status === 'collected' && <Notice tone="info">{t('web.journeyInApp')}</Notice>}
              {message && <Notice tone="error">{t(message)}</Notice>}
            </Card>

            {d.status === 'in_transit' && (
              <Card title={t('assignment.deliveryTitle')}>
                <Notice tone="info">{t('web.trackingInApp')}</Notice>
                <p className="text-sm">{t('assignment.photos', { count: data.photos })}</p>
                <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy === 'photo'} onChange={(e) => addPhotos(e.target.files)} className={fileInputClass} />
                <Field label={t('assignment.recipient')} hint={t('assignment.recipientHint')} value={recipient} onChange={(e) => setRecipient(e.target.value)} />
                <TextArea label={t('assignment.deliveryNote')} value={note} onChange={(e) => setNote(e.target.value)} />
                <Button busy={busy === 'driver_submit_delivery'} onClick={() => act('driver_submit_delivery', { p_recipient_name: recipient, p_note: note || null })}>
                  {t('assignment.submitDelivery')}
                </Button>
              </Card>
            )}

            {data.money && (
              <Card title={t('deliveries.agreedPrice')}>
                <div className="bg-hero hero-circles relative overflow-hidden rounded-2xl p-5">
                  <p className="num text-3xl font-bold text-white">{formatSantim(data.money.agreed_driver_price_santim)}</p>
                </div>
                {data.money.advance_santim != null && (
                  <Line
                    label={t('deliveries.advance')}
                    value={data.money.advance_paid_at ? t('deliveries.paidOn', { amount: formatSantim(data.money.advance_santim), date: formatDay(data.money.advance_paid_at, lang) }) : t('deliveries.notPaidYet', { amount: formatSantim(data.money.advance_santim) })}
                  />
                )}
                {data.money.balance_santim != null && (
                  <Line
                    label={t('deliveries.balance')}
                    value={data.money.balance_paid_at ? t('deliveries.paidOn', { amount: formatSantim(data.money.balance_santim), date: formatDay(data.money.balance_paid_at, lang) }) : t('deliveries.balanceAfter', { amount: formatSantim(data.money.balance_santim) })}
                  />
                )}
              </Card>
            )}
          </div>

          <div className="grid content-start gap-5">
            {(['pickup', 'delivery'] as const).map((kind) => {
              const place = d[kind];
              return (
                <Card key={kind} title={t(`request.steps.${kind}`)}>
                  <p className="flex items-center gap-2 font-semibold text-ink">
                    <span className={`grid h-8 w-8 place-items-center rounded-xl ${kind === 'pickup' ? 'bg-brand-50 text-brand-600' : 'bg-sun-100 text-sun-ink'}`}>
                      <Icon name="pin" size={16} />
                    </span>
                    {place.city}, {t(`region.${place.region}`)}
                  </p>
                  {d.released ? (
                    <>
                      {place.directions && <p className="text-sm">{place.directions}</p>}
                      {place.lat != null && place.lng != null ? (
                        <>
                          <p className="num select-all text-sm text-muted">
                            {place.lat}, {place.lng}
                          </p>
                          <a href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=15/${place.lat}/${place.lng}`} target="_blank" rel="noreferrer noopener" className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-brand-600 underline-offset-2 hover:underline">
                            {t('assignment.openMaps')}
                            <Icon name="arrowUp" size={14} />
                          </a>
                        </>
                      ) : (
                        <p className="text-sm font-medium text-danger">{t('assignment.noCoords')}</p>
                      )}
                    </>
                  ) : (
                    <p className="text-sm text-muted">{t('assignment.exactLater')}</p>
                  )}
                </Card>
              );
            })}
            <Card title={t('request.steps.goods')}>
              <p>{d.goods_summary}</p>
              <p className="text-sm text-muted">
                {t(`cargo.${d.cargo_category}`)} · {Number(d.weight_kg).toLocaleString()} kg · {t('request.goods.quantityShort', { count: d.quantity })}
              </p>
              {d.handling_notes && <p className="text-sm">{`${t('request.schedule.handling')}: ${d.handling_notes}`}</p>}
              {d.receipts.map((r, i) => (
                <Button key={r.id} variant="ghost" onClick={() => openReceipt(r.id)}>
                  {t('assignment.viewReceipt', { n: i + 1 })}
                </Button>
              ))}
            </Card>
            <Card title={t('assignment.contact')}>
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Icon name="phone" size={16} className="text-brand-600" />
                {d.support.phone ? `${d.support.phone}${d.support.hours ? ` · ${d.support.hours}` : ''}` : t('assignment.contactSoon')}
              </p>
              <p className="text-sm text-muted">{t('assignment.contactNote')}</p>
            </Card>
          </div>
        </div>
      )}
    </UserShell>
  );
}
