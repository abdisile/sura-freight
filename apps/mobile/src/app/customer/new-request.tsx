import { Ionicons } from '@expo/vector-icons';
import {
  checkUploadFile,
  earliestCollectionDate,
  fieldErrors,
  goodsSchema,
  placeSchema,
  PREFERRED_WINDOWS,
  scheduleSchema,
  shipmentPayload,
  type GoodsValues,
  type PlaceValues,
  type ScheduleValues,
} from '@freight/shared';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatDay } from '@/components/booking-status';
import { Button } from '@/components/button';
import { ChoiceChips } from '@/components/choice-chips';
import { DateField } from '@/components/date-field';
import { FormMessage } from '@/components/form-message';
import { TextField } from '@/components/text-field';
import { Brand, cardShadow } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { loadFormOptions, submitShipment, type FormOptions } from '@/lib/shipments-api';
import { pickImage, pickPdf, UploadError, uploadShipmentFile, type PickedFile, type UploadState } from '@/lib/upload';

const STEPS = ['goods', 'pickup', 'delivery', 'schedule', 'review'] as const;
const MAX_PHOTOS = 8;

type PlaceForm = { mapsUrl: string; lat: string; lng: string; region: string; city: string; directions: string };
const emptyPlace: PlaceForm = { mapsUrl: '', lat: '', lng: '', region: '', city: '', directions: '' };
const emptyGoods = { description: '', cargoCategory: '', weight: '', weightUnit: 'kg' as 'kg' | 't', length: '', width: '', height: '', quantity: '1' };
const emptySchedule = { date: '', window: '', handlingNotes: '' };

type FileUpload = { name: string; kind: 'goods_photo' | 'goods_receipt'; state: UploadState };

/** Customer "New request": goods → pickup → delivery → schedule → receipt and review → submit. */
export default function NewRequestScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const scroll = useRef<ScrollViewInstance>(null);

  const [options, setOptions] = useState<FormOptions | null>(null);
  const [optionsFailed, setOptionsFailed] = useState(false);
  const [step, setStep] = useState(0);
  const [goods, setGoods] = useState(emptyGoods);
  const [photos, setPhotos] = useState<PickedFile[]>([]);
  const [pickup, setPickup] = useState<PlaceForm>(emptyPlace);
  const [delivery, setDelivery] = useState<PlaceForm>(emptyPlace);
  const [schedule, setSchedule] = useState(emptySchedule);
  const [receipt, setReceipt] = useState<PickedFile | null>(null);
  const [entitled, setEntitled] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // One key per request form: sending again after a lost answer returns the same booking (M7.6).
  const clientKey = useRef<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ reference: string; uploads: FileUpload[] } | null>(null);
  const [parsed, setParsed] = useState<{ goods?: GoodsValues; pickup?: PlaceValues; delivery?: PlaceValues; schedule?: ScheduleValues }>({});

  const fetchOptions = () => loadFormOptions().then(setOptions, () => setOptionsFailed(true));
  useEffect(() => {
    loadFormOptions().then(setOptions, () => setOptionsFailed(true));
  }, []);

  const goTo = (next: number) => {
    setStep(next);
    setErrors({});
    setMessage(null);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  /** Validates the current step with the shared rules; moves on when it is fine. */
  function next() {
    const check =
      step === 0
        ? goodsSchema.safeParse(goods)
        : step === 1
          ? placeSchema.safeParse(pickup)
          : step === 2
            ? placeSchema.safeParse(delivery)
            : scheduleSchema(options?.minLeadHours ?? 24).safeParse(schedule);
    if (!check.success) {
      setErrors(fieldErrors(check.error));
      setMessage('request.fixErrors');
      return;
    }
    const key = (['goods', 'pickup', 'delivery', 'schedule'] as const)[step];
    setParsed((prev) => ({ ...prev, [key]: check.data }));
    goTo(step + 1);
  }

  async function submit() {
    if (!entitled) {
      setMessage('request.errors.entitlement');
      return;
    }
    const { goods: g, pickup: p, delivery: d, schedule: s } = parsed;
    if (!g || !p || !d || !s) return;
    setSubmitting(true);
    setMessage(null);
    clientKey.current ??= Crypto.randomUUID();
    const created = await submitShipment(shipmentPayload(g, p, d, s), clientKey.current);
    setSubmitting(false);
    if ('errorKey' in created) {
      setMessage(created.errorKey);
      return;
    }

    // The request exists now; its files upload into its folder, one after another.
    const files: { file: PickedFile; kind: FileUpload['kind'] }[] = [
      ...photos.map((file) => ({ file, kind: 'goods_photo' as const })),
      ...(receipt ? [{ file: receipt, kind: 'goods_receipt' as const }] : []),
    ];
    const uploads: FileUpload[] = files.map(({ file, kind }) => ({ name: file.name, kind, state: { phase: 'uploading', percent: 0 } }));
    setResult({ reference: created.reference, uploads });
    for (let i = 0; i < files.length; i++) {
      const update = (state: UploadState) =>
        setResult((prev) => prev && { ...prev, uploads: prev.uploads.map((u, j) => (j === i ? { ...u, state } : u)) });
      try {
        const handle = await uploadShipmentFile({ file: files[i].file, shipmentId: created.id, kind: files[i].kind, onState: update });
        await handle.promise;
      } catch (err) {
        update({ phase: 'failed', percent: 0, errorKey: err instanceof UploadError ? err.key : 'upload.errors.failed' });
      }
    }
  }

  function reset() {
    setGoods(emptyGoods);
    setPhotos([]);
    setPickup(emptyPlace);
    setDelivery(emptyPlace);
    setSchedule(emptySchedule);
    setReceipt(null);
    setEntitled(false);
    setParsed({});
    setResult(null);
    clientKey.current = null;
    goTo(0);
  }

  async function addPhoto(source: 'camera' | 'library') {
    setMessage(null);
    try {
      const file = await pickImage(source);
      if (!file) return;
      const problem = checkUploadFile('shipment-photos', file);
      if (problem) setMessage(problem);
      else setPhotos((prev) => [...prev, file].slice(0, MAX_PHOTOS));
    } catch (err) {
      setMessage(err instanceof UploadError ? err.key : 'upload.errors.failed');
    }
  }

  async function chooseReceipt(source: 'camera' | 'library' | 'pdf') {
    setMessage(null);
    try {
      const file = source === 'pdf' ? await pickPdf() : await pickImage(source);
      if (!file) return;
      const problem = checkUploadFile('goods-receipts', file);
      if (problem) setMessage(problem);
      else setReceipt(file);
    } catch (err) {
      setMessage(err instanceof UploadError ? err.key : 'upload.errors.failed');
    }
  }

  // ------------------------------------------------------------------------------------------
  if (result) {
    const busy = result.uploads.some((u) => u.state.phase === 'uploading' || u.state.phase === 'waiting' || u.state.phase === 'checking');
    return (
      <Screen>
        <View style={[styles.doneIcon, { backgroundColor: Brand.coral }]}>
          <Ionicons name="checkmark" size={40} color={Brand.navy} />
        </View>
        <Text style={[styles.title, styles.center, { color: theme.text, fontFamily: type.display }]}>{t('request.done.title')}</Text>
        <Text style={[styles.body, styles.center, { color: theme.textSecondary, fontFamily: type.body }]}>{t('request.done.body')}</Text>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
          <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('request.done.reference')}</Text>
          <Text selectable style={[styles.reference, { color: theme.text, fontFamily: type.bodyBold }]}>{result.reference}</Text>
        </View>
        {result.uploads.length > 0 && (
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
            {result.uploads.map((u, i) => (
              <View key={i} style={styles.uploadRow}>
                <Ionicons
                  name={u.state.phase === 'done' ? 'checkmark-circle' : u.state.phase === 'failed' ? 'alert-circle' : u.state.phase === 'waiting' ? 'cloud-offline-outline' : 'cloud-upload-outline'}
                  size={18}
                  color={u.state.phase === 'failed' ? theme.danger : theme.text}
                />
                <Text numberOfLines={1} style={[styles.small, styles.flex, { color: theme.text, fontFamily: type.body }]}>
                  {t(u.kind === 'goods_photo' ? 'request.photo' : 'request.receipt')}
                </Text>
                <Text style={[styles.small, { color: u.state.phase === 'failed' ? theme.danger : theme.textSecondary, fontFamily: type.body }]}>
                  {u.state.phase === 'uploading'
                    ? t('upload.uploading', { percent: u.state.percent })
                    : u.state.phase === 'waiting'
                      ? t('upload.waiting')
                      : u.state.phase === 'checking'
                        ? t('upload.checking')
                        : u.state.phase === 'done'
                          ? t('upload.done')
                          : t(u.state.errorKey ?? 'upload.errors.failed')}
                </Text>
              </View>
            ))}
          </View>
        )}
        <Button label={t('request.done.viewBookings')} icon="cube-outline" disabled={busy} onPress={() => router.navigate('/customer')} />
        <Button label={t('request.done.another')} variant="ghost" disabled={busy} onPress={reset} />
      </Screen>
    );
  }

  if (!options) {
    return (
      <Screen>
        {optionsFailed ? (
          <>
            <FormMessage tone="error">{t('errors.network')}</FormMessage>
            <Button label={t('onboarding.retry')} icon="refresh" onPress={fetchOptions} />
          </>
        ) : (
          <ActivityIndicator color={theme.accent} />
        )}
      </Screen>
    );
  }

  const stepKey = STEPS[step];
  const err = (key: string) => errors[key];

  return (
    <Screen scrollRef={scroll}>
      <View style={styles.header}>
        {step > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('request.back')} onPress={() => goTo(step - 1)} hitSlop={12}>
            <Ionicons name="chevron-back" size={26} color={theme.text} />
          </Pressable>
        )}
        <View style={styles.flex}>
          <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>
            {t('request.stepOf', { step: step + 1, total: STEPS.length })}
          </Text>
          <Text style={[styles.title, { color: theme.text, fontFamily: type.display }]}>{t(`request.steps.${stepKey}`)}</Text>
        </View>
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
        <View style={[styles.fill, { width: `${((step + 1) / STEPS.length) * 100}%` }]} />
      </View>

      {step === 0 && (
        <View style={styles.form}>
          <TextField
            label={t('request.goods.description')}
            hint={t('request.goods.descriptionHint')}
            value={goods.description}
            onChangeText={(description) => setGoods({ ...goods, description })}
            error={err('description')}
            multiline
          />
          <ChoiceChips
            label={t('request.goods.category')}
            options={options.categories.map((code) => ({ value: code, label: t(`cargo.${code}`) }))}
            value={goods.cargoCategory ? [goods.cargoCategory] : []}
            onChange={(v) => setGoods({ ...goods, cargoCategory: v[0] ?? '' })}
            error={err('cargoCategory')}
            errorText={err('cargoCategory') ? t(err('cargoCategory')) : undefined}
          />
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField
                label={t('request.goods.weight')}
                icon="barbell-outline"
                keyboardType="decimal-pad"
                value={goods.weight}
                onChangeText={(weight) => setGoods({ ...goods, weight })}
                error={err('weight')}
              />
            </View>
            <View style={styles.unit}>
              <ChoiceChips
                options={[
                  { value: 'kg', label: t('driver.vehicle.unitKg') },
                  { value: 't', label: t('driver.vehicle.unitTonnes') },
                ]}
                value={[goods.weightUnit]}
                onChange={(v) => v[0] && setGoods({ ...goods, weightUnit: v[0] as 'kg' | 't' })}
              />
            </View>
          </View>
          <TextField
            label={t('request.goods.quantity')}
            hint={t('request.goods.quantityHint')}
            keyboardType="number-pad"
            value={goods.quantity}
            onChangeText={(quantity) => setGoods({ ...goods, quantity })}
            error={err('quantity')}
          />
          <Text style={[styles.section, { color: theme.text, fontFamily: type.bodyMedium }]}>{t('request.goods.size')}</Text>
          <View style={styles.row}>
            {(['length', 'width', 'height'] as const).map((dim) => (
              <View key={dim} style={styles.flex}>
                <TextField
                  label={t(`driver.vehicle.${dim}`)}
                  keyboardType="number-pad"
                  value={goods[dim]}
                  onChangeText={(v) => setGoods({ ...goods, [dim]: v })}
                  error={err(dim)}
                />
              </View>
            ))}
          </View>

          <Text style={[styles.section, { color: theme.text, fontFamily: type.bodyMedium }]}>
            {t('request.goods.photos', { count: photos.length, max: MAX_PHOTOS })}
          </Text>
          {photos.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
              {photos.map((photo, i) => (
                <View key={`${photo.uri}-${i}`}>
                  <Image source={{ uri: photo.uri }} style={styles.thumb} accessibilityIgnoresInvertColors />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('request.removePhoto')}
                    onPress={() => setPhotos(photos.filter((_, j) => j !== i))}
                    style={styles.remove}
                    hitSlop={8}
                  >
                    <Ionicons name="close" size={14} color={Brand.cream} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          )}
          {photos.length < MAX_PHOTOS && (
            <View style={styles.row}>
              {Platform.OS !== 'web' && (
                <View style={styles.flex}>
                  <Button label={t('upload.takePhoto')} icon="camera-outline" iconPosition="left" variant="outline" size="md" onPress={() => addPhoto('camera')} />
                </View>
              )}
              <View style={styles.flex}>
                <Button label={t('upload.choosePhoto')} icon="images-outline" iconPosition="left" variant="outline" size="md" onPress={() => addPhoto('library')} />
              </View>
            </View>
          )}
        </View>
      )}

      {(step === 1 || step === 2) && (
        <PlaceStep
          key={step}
          kind={step === 1 ? 'pickup' : 'delivery'}
          value={step === 1 ? pickup : delivery}
          onChange={step === 1 ? setPickup : setDelivery}
          regions={options.regions}
          errors={errors}
        />
      )}

      {step === 3 && (
        <View style={styles.form}>
          <DateField
            label={t('request.schedule.date')}
            value={schedule.date || null}
            minimumDate={new Date(`${earliestCollectionDate(options.minLeadHours)}T00:00:00`)}
            onChange={(date) => setSchedule({ ...schedule, date })}
            error={err('date')}
          />
          <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
            {t('request.schedule.dateHint', { hours: options.minLeadHours })}
          </Text>
          <ChoiceChips
            label={t('request.schedule.window')}
            options={PREFERRED_WINDOWS.map((w) => ({ value: w, label: t(`request.windows.${w}`) }))}
            value={schedule.window ? [schedule.window] : []}
            onChange={(v) => setSchedule({ ...schedule, window: v[0] ?? '' })}
            error={err('window')}
            errorText={err('window') ? t(err('window')) : undefined}
          />
          <TextField
            label={t('request.schedule.handling')}
            hint={t('request.schedule.handlingHint')}
            value={schedule.handlingNotes}
            onChangeText={(handlingNotes) => setSchedule({ ...schedule, handlingNotes })}
            error={err('handlingNotes')}
            multiline
          />
          <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('request.schedule.noGuarantee')}</Text>
        </View>
      )}

      {step === 4 && parsed.goods && parsed.pickup && parsed.delivery && parsed.schedule && (
        <View style={styles.form}>
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
            <Text style={[styles.cardTitle, { color: theme.text, fontFamily: type.bodyBold }]}>{t('request.receipt')}</Text>
            <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('request.receiptHint')}</Text>
            {receipt ? (
              <View style={styles.uploadRow}>
                <Ionicons name="document-attach-outline" size={18} color={theme.text} />
                <Text numberOfLines={1} style={[styles.small, styles.flex, { color: theme.text, fontFamily: type.body }]}>{receipt.name}</Text>
                <Button label={t('request.remove')} variant="ghost" size="md" fullWidth={false} onPress={() => setReceipt(null)} />
              </View>
            ) : (
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button label={t('upload.choosePhoto')} icon="images-outline" iconPosition="left" variant="outline" size="md" onPress={() => chooseReceipt('library')} />
                </View>
                <View style={styles.flex}>
                  <Button label={t('upload.choosePdf')} icon="document-outline" iconPosition="left" variant="outline" size="md" onPress={() => chooseReceipt('pdf')} />
                </View>
              </View>
            )}
          </View>

          <Summary goods={parsed.goods} pickup={parsed.pickup} delivery={parsed.delivery} schedule={parsed.schedule} photos={photos.length} onEdit={goTo} />

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: entitled }}
            onPress={() => setEntitled(!entitled)}
            style={[styles.confirm, { borderColor: entitled ? theme.accent : theme.backgroundSelected }]}
          >
            <Ionicons name={entitled ? 'checkbox' : 'square-outline'} size={22} color={entitled ? theme.accent : theme.textSecondary} />
            <Text style={[styles.small, styles.flex, { color: theme.text, fontFamily: type.body }]}>{t('request.entitlement')}</Text>
          </Pressable>
        </View>
      )}

      {message && <FormMessage tone="error">{t(message)}</FormMessage>}

      {step < STEPS.length - 1 ? (
        <Button label={t('request.next')} icon="arrow-forward" onPress={next} />
      ) : (
        <Button label={t('request.submit')} icon="send" loading={submitting} onPress={submit} />
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------------------------------------

function Screen({ children, scrollRef }: { children: React.ReactNode; scrollRef?: React.Ref<ScrollViewInstance> }) {
  const theme = useTheme();
  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.flex}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function PlaceStep({
  kind,
  value,
  onChange,
  regions,
  errors,
}: {
  kind: 'pickup' | 'delivery';
  value: PlaceForm;
  onChange: (next: PlaceForm) => void;
  regions: string[];
  errors: Record<string, string>;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const set = (key: keyof PlaceForm) => (v: string) => onChange({ ...value, [key]: v });

  async function useMyLocation() {
    setLocating(true);
    setLocationNote(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setLocationNote(t('request.place.locationDenied'));
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      onChange({ ...value, lat: position.coords.latitude.toFixed(6), lng: position.coords.longitude.toFixed(6) });
      setLocationNote(t('request.place.located', { metres: Math.round(position.coords.accuracy ?? 0) }));
    } catch {
      setLocationNote(t('request.place.locationFailed'));
    } finally {
      setLocating(false);
    }
  }

  const hasCoords = value.lat !== '' && value.lng !== '';
  return (
    <View style={styles.form}>
      <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t(`request.place.${kind}Intro`)}</Text>
      <ChoiceChips
        label={t('request.place.region')}
        options={regions.map((code) => ({ value: code, label: t(`region.${code}`) }))}
        value={value.region ? [value.region] : []}
        onChange={(v) => set('region')(v[0] ?? '')}
        error={errors.region}
        errorText={errors.region ? t(errors.region) : undefined}
      />
      <TextField label={t('request.place.city')} icon="business-outline" value={value.city} onChangeText={set('city')} error={errors.city} autoCapitalize="words" />
      <TextField
        label={t('request.place.directions')}
        hint={t('request.place.directionsHint')}
        value={value.directions}
        onChangeText={set('directions')}
        error={errors.directions}
        multiline
      />
      <TextField
        label={t('request.place.mapsUrl')}
        hint={t('request.place.mapsUrlHint')}
        icon="link-outline"
        value={value.mapsUrl}
        onChangeText={set('mapsUrl')}
        error={errors.mapsUrl}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />
      <Button label={t('request.place.useMyLocation')} icon="locate-outline" iconPosition="left" variant="secondary" size="md" loading={locating} onPress={useMyLocation} />
      {(locationNote || hasCoords) && (
        <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
          {locationNote ?? t('request.place.coords', { lat: value.lat, lng: value.lng })}
        </Text>
      )}
      {manual || errors.lat || errors.lng ? (
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField label={t('request.place.lat')} keyboardType="numbers-and-punctuation" value={value.lat} onChangeText={set('lat')} error={errors.lat} />
          </View>
          <View style={styles.flex}>
            <TextField label={t('request.place.lng')} keyboardType="numbers-and-punctuation" value={value.lng} onChangeText={set('lng')} error={errors.lng} />
          </View>
        </View>
      ) : (
        <Button label={t('request.place.enterCoords')} variant="ghost" size="md" fullWidth={false} onPress={() => setManual(true)} />
      )}
      {/* PLACEHOLDER(D-17): map pin picker once a map provider is approved. */}
    </View>
  );
}

function Summary({
  goods,
  pickup,
  delivery,
  schedule,
  photos,
  onEdit,
}: {
  goods: GoodsValues;
  pickup: PlaceValues;
  delivery: PlaceValues;
  schedule: ScheduleValues;
  photos: number;
  onEdit: (step: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const place = (p: PlaceValues) =>
    `${p.city}, ${t(`region.${p.region}`)}${p.coordsMissing ? ` · ${t('request.place.noCoords')}` : ''}`;
  const sections: { step: number; title: string; lines: string[] }[] = [
    {
      step: 0,
      title: t('request.steps.goods'),
      lines: [
        goods.description,
        `${t(`cargo.${goods.cargoCategory}`)} · ${goods.weightKg.toLocaleString()} kg · ${t('request.goods.quantityShort', { count: goods.quantity })}`,
        ...(goods.length && goods.width && goods.height ? [`${goods.length} × ${goods.width} × ${goods.height} cm`] : []),
        t('request.goods.photosShort', { count: photos }),
      ],
    },
    { step: 1, title: t('request.steps.pickup'), lines: [place(pickup), ...(pickup.directions ? [pickup.directions] : [])] },
    { step: 2, title: t('request.steps.delivery'), lines: [place(delivery), ...(delivery.directions ? [delivery.directions] : [])] },
    {
      step: 3,
      title: t('request.steps.schedule'),
      lines: [`${formatDay(schedule.date, i18n.language)} · ${t(`request.windows.${schedule.window}`)}`, ...(schedule.handlingNotes ? [schedule.handlingNotes] : [])],
    },
  ];
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
      {sections.map((section, i) => (
        <View key={section.step} style={[styles.summaryBlock, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.backgroundSelected }]}>
          <View style={styles.uploadRow}>
            <Text style={[styles.cardTitle, styles.flex, { color: theme.text, fontFamily: type.bodyBold }]}>{section.title}</Text>
            <Pressable accessibilityRole="button" onPress={() => onEdit(section.step)} hitSlop={8}>
              <Text style={[styles.small, { color: theme.accentText, fontFamily: type.bodyMedium }]}>{t('request.edit')}</Text>
            </Pressable>
          </View>
          {section.lines.map((line, j) => (
            <Text key={j} style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
              {line}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 20, gap: 18, paddingBottom: 48 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 32, lineHeight: 38, letterSpacing: -0.6 },
  center: { textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 18 },
  section: { fontSize: 14, marginBottom: -8 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: Brand.coral },
  form: { gap: 16 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  unit: { paddingTop: 28 },
  photos: { gap: 10 },
  thumb: { width: 84, height: 84, borderRadius: 16 },
  remove: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(20,33,61,0.8)', alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  cardTitle: { fontSize: 16 },
  summaryBlock: { gap: 4, paddingTop: 10 },
  confirm: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', borderWidth: 1.5, borderRadius: 16, padding: 14 },
  uploadRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  doneIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginTop: 24 },
  reference: { fontSize: 24, letterSpacing: 1 },
});
