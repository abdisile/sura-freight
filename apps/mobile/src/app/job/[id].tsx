import { Ionicons } from '@expo/vector-icons';
import { bidSchema, fieldErrors, formatSantim, todayIso } from '@freight/shared';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/curved-header';
import { SkeletonList } from '@/components/ui';
import { formatDay } from '@/components/booking-status';
import { Button } from '@/components/button';
import { ChoiceChips } from '@/components/choice-chips';
import { DateField } from '@/components/date-field';
import { FormMessage } from '@/components/form-message';
import { BigCountdown } from '@/components/countdown';
import { TextField } from '@/components/text-field';
import { cardShadow } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useMinuteClock } from '@/lib/clock';
import { loadJob, placeBid, type Job, type MyBid, type OwnVehicle } from '@/lib/jobs-api';
import { useLiveRefresh } from '@/lib/realtime';

/** Driver job detail (area-level only) with the bid form, or the driver's bid once placed. */
export default function JobDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const now = useMinuteClock();
  const [data, setData] = useState<{ job: Job | null; bid: MyBid | null; vehicles: OwnVehicle[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState({ price: '', vehicleId: '', availableFrom: '', note: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Set by the live countdown the moment bidding closes, so the form disappears without a reload.
  const [expired, setExpired] = useState(false);
  // Editing a field clears its error.
  const update = (key: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors(({ [key]: _cleared, ...rest }) => rest);
    setMessage(null);
  };

  const load = useCallback(async () => {
    try {
      setData(await loadJob(id));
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
  useLiveRefresh(id ? [{ table: 'job_posts', filter: `id=eq.${id}` }, { table: 'bids', filter: `job_post_id=eq.${id}` }] : null, load);

  const job = data?.job;
  const open = !!job && job.status === 'open' && !expired && new Date(job.bid_deadline).getTime() > now;
  const fitting = (data?.vehicles ?? []).filter((v) => !job || (Number(v.capacity_kg) >= Number(job.weight_kg) && (!job.required_vehicle_category || v.category_code === job.required_vehicle_category)));
  const vehicleId = form.vehicleId || (fitting.length === 1 ? fitting[0].id : '');

  async function submit() {
    if (!job) return;
    const parsed = bidSchema(todayIso()).safeParse({ ...form, vehicleId });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      setMessage('request.fixErrors');
      return;
    }
    setErrors({});
    setBusy(true);
    setMessage(null);
    const error = await placeBid({
      jobId: job.id,
      vehicleId: parsed.data.vehicleId,
      priceSantim: parsed.data.price,
      availableFrom: parsed.data.availableFrom,
      note: parsed.data.note,
    });
    setBusy(false);
    if (error) setMessage(error);
    else await load();
  }

  return (
    <Screen back title={job ? `${job.pickup_city} → ${job.delivery_city}` : t('jobs.title')} subtitle={job?.job_code}>
      {failed && <FormMessage tone="error">{t('errors.network')}</FormMessage>}
      {!data && !failed && <SkeletonList count={2} />}
      {data && !job && <FormMessage tone="info">{t('jobs.gone')}</FormMessage>}
      {job && (
        <View style={styles.block}>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
            {job.status === 'open' && <BigCountdown deadline={job.bid_deadline} onExpire={() => setExpired(true)} />}
            <Text style={[styles.body, { color: theme.text, fontFamily: type.bodyMedium }]}>{job.goods_summary}</Text>
            <Row icon="pricetags-outline" label={t('request.goods.category')} value={t(`cargo.${job.cargo_category}`)} />
            <Row icon="barbell-outline" label={t('request.goods.weight')} value={`${Number(job.weight_kg).toLocaleString()} kg`} />
            <Row icon="cube-outline" label={t('request.goods.quantity')} value={String(job.quantity)} />
            {job.length_cm && job.width_cm && job.height_cm ? (
              <Row icon="resize-outline" label={t('admin.shipments.size')} value={`${job.length_cm} × ${job.width_cm} × ${job.height_cm} cm`} />
            ) : null}
            <Row icon="car-outline" label={t('jobs.vehicleNeeded')} value={job.required_vehicle_category ? t(`vehicleCategory.${job.required_vehicle_category}`) : t('admin.shipments.anyVehicle')} />
            <Row icon="radio-button-on" label={t('request.steps.pickup')} value={`${job.pickup_city}, ${t(`region.${job.pickup_region}`)}`} />
            <Row icon="location-outline" label={t('request.steps.delivery')} value={`${job.delivery_city}, ${t(`region.${job.delivery_region}`)}`} />
            {job.approx_distance_km ? <Row icon="navigate-outline" label={t('admin.shipments.distance')} value={`~${job.approx_distance_km} km`} /> : null}
            <Row icon="calendar-outline" label={t('jobs.collection')} value={`${formatDay(job.collection_date, i18n.language)} · ${t(`request.windows.${job.collection_window}`)}`} />
            <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('jobs.exactLater')}</Text>
          </View>

          {data.bid ? (
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
              <View style={styles.between}>
                <Text style={[styles.cardTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{t('jobs.yourBid')}</Text>
                <View style={[styles.chip, { backgroundColor: data.bid.status === 'selected' ? theme.primarySoft : theme.backgroundSelected }]}>
                  <Text style={[styles.small, { color: data.bid.status === 'selected' ? theme.primaryText : theme.text, fontFamily: type.bodyMedium }]}>
                    {t(`jobs.bidStatus.${data.bid.status}`)}
                  </Text>
                </View>
              </View>
              <Text style={[styles.price, { color: theme.text, fontFamily: type.bodyBold }]}>{formatSantim(data.bid.price_santim)}</Text>
              <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
                {t('jobs.availableFrom', { date: formatDay(data.bid.available_from, i18n.language) })}
              </Text>
              {data.bid.note ? <Text style={[styles.small, { color: theme.text, fontFamily: type.body }]}>“{data.bid.note}”</Text> : null}
              <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t(`jobs.bidStatusBody.${data.bid.status}`)}</Text>
            </View>
          ) : open ? (
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
              <Text style={[styles.cardTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{t('jobs.placeBid')}</Text>
              <TextField
                label={t('jobs.price')}
                hint={t('jobs.priceHint')}
                icon="cash-outline"
                keyboardType="decimal-pad"
                value={form.price}
                onChangeText={(price) => update('price', price)}
                error={errors.price}
              />
              {fitting.length === 0 ? (
                <FormMessage tone="error">{t('jobs.noFittingVehicle')}</FormMessage>
              ) : (
                <ChoiceChips
                  label={t('jobs.vehicle')}
                  options={fitting.map((v) => ({ value: v.id, label: `${t(`vehicleCategory.${v.category_code}`)} · ${v.plate_number}` }))}
                  value={vehicleId ? [vehicleId] : []}
                  onChange={(next) => update('vehicleId', next[0] ?? '')}
                  error={errors.vehicleId}
                  errorText={errors.vehicleId ? t(errors.vehicleId) : undefined}
                />
              )}
              <DateField
                label={t('jobs.availableFromLabel')}
                value={form.availableFrom || null}
                minimumDate={new Date()}
                onChange={(availableFrom) => update('availableFrom', availableFrom)}
                error={errors.availableFrom}
              />
              <TextField label={t('jobs.note')} hint={t('jobs.noteHint')} value={form.note} onChangeText={(note) => update('note', note)} error={errors.note} multiline />
              {message && <FormMessage tone="error">{t(message)}</FormMessage>}
              <Button label={t('jobs.sendBid')} icon="send" loading={busy} disabled={fitting.length === 0} onPress={submit} />
              <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('jobs.bidPrivate')}</Text>
            </View>
          ) : (
            <FormMessage tone="info">{t('jobs.closedNoBid')}</FormMessage>
          )}
        </View>
      )}
    </Screen>
  );
}

function Row({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  const theme = useTheme();
  const type = useTypeface();
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={16} color={theme.textSecondary} />
      <Text style={[styles.small, styles.label, { color: theme.textSecondary, fontFamily: type.body }]}>{label}</Text>
      <Text style={[styles.small, styles.value, { color: theme.text, fontFamily: type.bodyMedium }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14 },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  cardTitle: { fontSize: 17 },
  body: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { width: 120 },
  value: { flex: 1, textAlign: 'right' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  price: { fontSize: 26 },
});
