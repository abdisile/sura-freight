import { Ionicons } from '@expo/vector-icons';
import { formatSantim } from '@freight/shared';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/curved-header';
import { SkeletonList } from '@/components/ui';
import { formatDay, formatMoment } from '@/components/booking-status';
import { Button } from '@/components/button';
import { FormMessage } from '@/components/form-message';
import { TextField } from '@/components/text-field';
import { Brand, cardShadow } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { journeyAction, loadAssignment, receiptLink, type AssignmentDetails, type MyAssignment } from '@/lib/jobs-api';
import { useLiveRefresh } from '@/lib/realtime';
import { startTracking, stopTracking, trackingIsBackgroundCapable, trackingStore } from '@/lib/tracking';
import { pickImage, UploadError, uploadShipmentFile } from '@/lib/upload';

const STEPS = ['advance_paid', 'collected', 'in_transit', 'delivered', 'settled'] as const;
const stepIndex = (status: string) => (status === 'delivery_review' ? 2.5 : STEPS.indexOf(status as (typeof STEPS)[number]));

/** Opens coordinates (or the customer's maps link) in the phone's own maps app. */
function openMaps(place: AssignmentDetails['pickup']) {
  if (place.lat != null && place.lng != null) {
    const url =
      Platform.OS === 'ios'
        ? `maps://?q=${place.lat},${place.lng}`
        : Platform.OS === 'android'
          ? `geo:${place.lat},${place.lng}?q=${place.lat},${place.lng}`
          : `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=15/${place.lat}/${place.lng}`;
    void Linking.openURL(url);
  } else if (place.maps_url) {
    void Linking.openURL(place.maps_url);
  }
}

/** Driver: one assigned job, from collection to settlement. Live. */
export default function AssignmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const { session } = useAuth();
  const userId = session?.user.id;
  const tracking = useSyncExternalStore(trackingStore.subscribe, trackingStore.get, trackingStore.get);
  const [data, setData] = useState<{ details: AssignmentDetails; money: MyAssignment['money']; photos: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'success' | 'info'; key: string } | null>(null);
  const [recipient, setRecipient] = useState('');
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await loadAssignment(id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useLiveRefresh(
    id && userId
      ? [
          { table: 'assignments', filter: `id=eq.${id}` },
          { table: 'journey_events', filter: `assignment_id=eq.${id}` },
          { table: 'delivery_evidence', filter: `assignment_id=eq.${id}` },
          { table: 'payouts', filter: `driver_id=eq.${userId}` },
        ]
      : null,
    load,
  );

  const status = data?.details.status;
  const trackingThis = tracking.trip?.assignmentId === id;
  // Share location only while on the road; stop as soon as the booking leaves "in transit".
  useEffect(() => {
    if (!data) return;
    if (status === 'in_transit' && !trackingThis) void startTracking(id, data.details.shipment_id);
    if (status !== 'in_transit' && trackingThis) void stopTracking();
  }, [status, trackingThis, id, data]);

  async function act(action: 'driver_confirm_collection' | 'driver_start_journey' | 'driver_submit_delivery', extra = {}) {
    setBusy(action);
    setMessage(null);
    const error = await journeyAction(action, id, extra);
    if (!error && action === 'driver_start_journey' && data) {
      const problem = await startTracking(id, data.details.shipment_id);
      if (problem) setMessage({ tone: 'error', key: problem });
    }
    if (!error && action === 'driver_submit_delivery') await stopTracking();
    setBusy(null);
    if (error) setMessage({ tone: 'error', key: error });
    await load();
  }

  async function addPhoto(source: 'camera' | 'library') {
    setMessage(null);
    try {
      const file = await pickImage(source);
      if (!file) return;
      setBusy('photo');
      const handle = await uploadShipmentFile({ file, shipmentId: id, kind: 'delivery_photo', onState: () => {} });
      const result = await handle.promise;
      if (result.phase !== 'done') setMessage({ tone: 'error', key: result.errorKey ?? 'upload.errors.failed' });
      await load();
    } catch (err) {
      setMessage({ tone: 'error', key: err instanceof UploadError ? err.key : 'upload.errors.failed' });
    } finally {
      setBusy(null);
    }
  }

  async function openReceipt(fileId: string) {
    const url = await receiptLink(fileId);
    if (url) await WebBrowser.openBrowserAsync(url);
    else setMessage({ tone: 'error', key: 'admin.review.errors.viewFailed' });
  }

  const d = data?.details;
  const card = [styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)];
  const small = (color: string = theme.textSecondary) => [styles.small, { color, fontFamily: type.body }];

  return (
    <Screen back title={d ? `${d.pickup.city} → ${d.delivery.city}` : t('assignment.title')} subtitle={d?.job_code}>
      {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
      {!data && !failed && <SkeletonList count={2} />}
      {d && data && (
        <View style={styles.block}>
          {/* Progress */}
          <View style={card}>
            {STEPS.map((step, i) => {
              const done = stepIndex(d.status) >= i;
              return (
                <View key={step} style={styles.row}>
                  <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={done ? Brand.coral : theme.textSecondary} />
                  <Text style={[styles.body, { color: done ? theme.text : theme.textSecondary, fontFamily: done ? type.bodyMedium : type.body }]}>{t(`assignment.steps.${step}`)}</Text>
                </View>
              );
            })}
            <Text style={small()}>{t(`assignment.statusBody.${d.status}`, { defaultValue: t('assignment.statusBody.waiting') })}</Text>
          </View>

          {/* Action for the current step */}
          {d.status === 'advance_paid' && (
            <Button label={t('assignment.confirmCollection')} icon="cube" loading={busy === 'driver_confirm_collection'} onPress={() => act('driver_confirm_collection')} />
          )}
          {d.status === 'collected' && (
            <Button label={t('assignment.startJourney')} icon="navigate" loading={busy === 'driver_start_journey'} onPress={() => act('driver_start_journey')} />
          )}
          {d.status === 'in_transit' && (
            <View style={card}>
              <View style={styles.row}>
                <Ionicons name={trackingThis ? 'radio' : 'radio-outline'} size={18} color={trackingThis ? Brand.coral : theme.textSecondary} />
                <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>
                  {t(trackingThis ? 'tracking.sharing' : 'tracking.notSharing')}
                </Text>
              </View>
              <Text style={small()}>
                {t(trackingThis && tracking.trip?.mode === 'background' ? 'tracking.backgroundOn' : trackingIsBackgroundCapable ? 'tracking.keepOpen' : 'tracking.expoGo')}
              </Text>
              {tracking.lastSentAt && trackingThis && <Text style={small()}>{t('tracking.lastSent', { time: formatMoment(tracking.lastSentAt, i18n.language) })}</Text>}
              {tracking.queued > 0 && <Text style={small(theme.sun)}>{t('tracking.queued', { count: tracking.queued })}</Text>}
              {!trackingThis && <Button label={t('tracking.resume')} icon="radio" variant="secondary" size="md" onPress={() => startTracking(id, d.shipment_id)} />}
            </View>
          )}
          {d.status === 'in_transit' && (
            <View style={card}>
              <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t('assignment.deliveryTitle')}</Text>
              <Text style={small()}>{t('assignment.photos', { count: data.photos })}</Text>
              <View style={styles.row}>
                {Platform.OS !== 'web' && (
                  <View style={styles.flex}>
                    <Button label={t('upload.takePhoto')} icon="camera-outline" iconPosition="left" variant="outline" size="md" loading={busy === 'photo'} onPress={() => addPhoto('camera')} />
                  </View>
                )}
                <View style={styles.flex}>
                  <Button label={t('upload.choosePhoto')} icon="images-outline" iconPosition="left" variant="outline" size="md" loading={busy === 'photo'} onPress={() => addPhoto('library')} />
                </View>
              </View>
              <TextField label={t('assignment.recipient')} hint={t('assignment.recipientHint')} value={recipient} onChangeText={setRecipient} autoCapitalize="words" />
              <TextField label={t('assignment.deliveryNote')} value={note} onChangeText={setNote} multiline />
              <Button
                label={t('assignment.submitDelivery')}
                icon="checkmark-done"
                loading={busy === 'driver_submit_delivery'}
                onPress={() => act('driver_submit_delivery', { p_recipient_name: recipient, p_note: note || null })}
              />
            </View>
          )}
          {message && <FormMessage tone={message.tone}>{t(message.key)}</FormMessage>}

          {/* Places */}
          {(['pickup', 'delivery'] as const).map((kind) => {
            const place = d[kind];
            return (
              <View key={kind} style={card}>
                <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t(`request.steps.${kind}`)}</Text>
                <Text style={[styles.body, { color: theme.text, fontFamily: type.bodyMedium }]}>
                  {place.city}, {t(`region.${place.region}`)}
                </Text>
                {d.released ? (
                  <>
                    {place.directions ? <Text style={small(theme.text)}>{place.directions}</Text> : null}
                    {place.lat != null && place.lng != null ? <Text selectable style={small()}>{`${place.lat}, ${place.lng}`}</Text> : <Text style={small(theme.danger)}>{t('assignment.noCoords')}</Text>}
                    {(place.lat != null || place.maps_url) && <Button label={t('assignment.openMaps')} icon="map-outline" iconPosition="left" variant="secondary" size="md" onPress={() => openMaps(place)} />}
                  </>
                ) : (
                  <Text style={small()}>{t('assignment.exactLater')}</Text>
                )}
              </View>
            );
          })}

          {/* Goods */}
          <View style={card}>
            <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t('request.steps.goods')}</Text>
            <Text style={small(theme.text)}>{d.goods_summary}</Text>
            <Text style={small()}>
              {`${t(`cargo.${d.cargo_category}`)} · ${Number(d.weight_kg).toLocaleString()} kg · ${t('request.goods.quantityShort', { count: d.quantity })}`}
            </Text>
            <Text style={small()}>{t('jobs.collectionOn', { date: formatDay(d.collection_date, i18n.language), window: t(`request.windows.${d.collection_window}`) })}</Text>
            {d.handling_notes ? <Text style={small(theme.text)}>{`${t('request.schedule.handling')}: ${d.handling_notes}`}</Text> : null}
            {d.receipts.map((r, i) => (
              <Button key={r.id} label={t('assignment.viewReceipt', { n: i + 1 })} icon="document-text-outline" iconPosition="left" variant="outline" size="md" onPress={() => openReceipt(r.id)} />
            ))}
          </View>

          {/* Money: own amounts only */}
          {data.money && (
            <View style={card}>
              <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t('deliveries.agreedPrice')}</Text>
              <Text style={[styles.price, { color: theme.text, fontFamily: type.bodyBold }]}>{formatSantim(data.money.agreed_driver_price_santim)}</Text>
              {data.money.advance_santim != null && (
                <Text style={small()}>
                  {data.money.advance_paid_at
                    ? `${t('deliveries.advance')}: ${t('deliveries.paidOn', { amount: formatSantim(data.money.advance_santim), date: formatDay(data.money.advance_paid_at, i18n.language) })}`
                    : `${t('deliveries.advance')}: ${t('deliveries.notPaidYet', { amount: formatSantim(data.money.advance_santim) })}`}
                </Text>
              )}
              {data.money.balance_santim != null && (
                <Text style={small()}>
                  {data.money.balance_paid_at
                    ? `${t('deliveries.balance')}: ${t('deliveries.paidOn', { amount: formatSantim(data.money.balance_santim), date: formatDay(data.money.balance_paid_at, i18n.language) })}`
                    : `${t('deliveries.balance')}: ${t('deliveries.balanceAfter', { amount: formatSantim(data.money.balance_santim) })}`}
                </Text>
              )}
            </View>
          )}

          {/* Business contact, never the customer's */}
          <View style={card}>
            <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t('assignment.contact')}</Text>
            <Text style={small()}>{d.support.phone ? `${d.support.phone}${d.support.hours ? ` · ${d.support.hours}` : ''}` : t('assignment.contactSoon')}</Text>
            <Text style={small()}>{t('assignment.contactNote')}</Text>
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14 },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  title: { fontSize: 17 },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  price: { fontSize: 22 },
});
