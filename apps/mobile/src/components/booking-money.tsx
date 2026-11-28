import { Ionicons } from '@expo/vector-icons';
import { fieldErrors, formatSantim, PAYMENT_METHODS, paymentSchema, todayIso, type BookingStatus } from '@freight/shared';
import * as Crypto from 'expo-crypto';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { formatDay } from '@/components/booking-status';
import { Button } from '@/components/button';
import { ChoiceChips } from '@/components/choice-chips';
import { DateField } from '@/components/date-field';
import { FormMessage } from '@/components/form-message';
import { TextField } from '@/components/text-field';
import { Brand, cardShadow } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useLiveRefresh } from '@/lib/realtime';
import { acceptQuote, loadMoney, submitPayment, type CustomerPayment, type PaymentAccount, type Quote } from '@/lib/shipments-api';
import { pickImage, pickPdf, UploadError, uploadShipmentFile, type PickedFile, type UploadState } from '@/lib/upload';

const PAID: BookingStatus[] = ['paid', 'advance_paid', 'collected', 'in_transit', 'delivery_review', 'delivered', 'settled'];

/** Customer money steps: the quote (total only), payment instructions and form, then its status. */
export function BookingMoney({ shipmentId, status, reference }: { shipmentId: string; status: BookingStatus; reference: string }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const [money, setMoney] = useState<{ quote: Quote | null; accounts: PaymentAccount[]; payments: CustomerPayment[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    loadMoney(shipmentId).then(setMoney, () => {});
  }, [shipmentId]);
  // Reload whenever the booking moves on (the parent screen hears status changes live).
  useEffect(() => {
    loadMoney(shipmentId).then(setMoney, () => {});
  }, [shipmentId, status]);
  useLiveRefresh([{ table: 'quotes', filter: `shipment_id=eq.${shipmentId}` }], load);

  if (!money || !['quoted', 'awaiting_payment', 'payment_review', ...PAID].includes(status)) return null;
  const { quote, payments } = money;
  const latest = payments[0];
  const card = [styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)];

  if (status === 'quoted' && quote) {
    return (
      <View style={card}>
        <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t('money.yourPrice')}</Text>
        <Text style={[styles.total, { color: theme.text, fontFamily: type.display }]}>{formatSantim(quote.total_santim)}</Text>
        <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('money.includes')}</Text>
        {quote.expires_at && (
          <Text style={[styles.small, { color: theme.accentText, fontFamily: type.bodyMedium }]}>
            {t('money.validUntil', { date: formatDay(quote.expires_at, i18n.language) })}
          </Text>
        )}
        {message && <FormMessage tone="error">{t(message)}</FormMessage>}
        <Button
          label={t('money.accept')}
          icon="checkmark"
          loading={busy}
          onPress={async () => {
            setBusy(true);
            setMessage(await acceptQuote(quote.id));
            setBusy(false);
          }}
        />
        <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('money.questions')}</Text>
      </View>
    );
  }

  if (status === 'awaiting_payment' && quote) {
    return <PaymentForm shipmentId={shipmentId} reference={reference} quote={quote} accounts={money.accounts} rejected={latest?.status === 'rejected' ? latest : null} />;
  }

  if (status === 'payment_review' && latest) {
    return (
      <View style={card}>
        <View style={styles.row}>
          <Ionicons name="hourglass-outline" size={18} color={theme.text} />
          <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t('money.checking')}</Text>
        </View>
        <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
          {t('money.submittedLine', { amount: formatSantim(latest.amount_claimed_santim), ref: latest.transaction_ref, date: formatDay(latest.paid_on, i18n.language) })}
        </Text>
        <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('money.checkingBody')}</Text>
      </View>
    );
  }

  if (PAID.includes(status) && quote) {
    return (
      <View style={card}>
        <View style={styles.row}>
          <Ionicons name="checkmark-circle" size={20} color={Brand.coral} />
          <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t('money.paid')}</Text>
        </View>
        <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('money.paidBody', { amount: formatSantim(quote.total_santim) })}</Text>
      </View>
    );
  }
  return null;
}

function PaymentForm({ shipmentId, reference, quote, accounts, rejected }: { shipmentId: string; reference: string; quote: Quote; accounts: PaymentAccount[]; rejected: CustomerPayment | null }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const [form, setForm] = useState({ method: '', accountId: '', transactionRef: '', amount: (quote.total_santim / 100).toFixed(2), paidOn: todayIso() });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [proof, setProof] = useState<PickedFile | null>(null);
  const [upload, setUpload] = useState<UploadState | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // One key per payment attempt: a retried submission cannot create a second payment.
  const [key] = useState(() => Crypto.randomUUID());

  const update = (k: keyof typeof form, v: string) => {
    setForm((prev) => ({ ...prev, [k]: v, ...(k === 'method' ? { accountId: '' } : {}) }));
    setErrors(({ [k]: _cleared, ...rest }) => rest);
    setMessage(null);
  };
  const shown = accounts.filter((a) => !form.method || a.method === form.method);
  const lang = i18n.language as 'en' | 'om' | 'am';

  async function choose(source: 'camera' | 'library' | 'pdf') {
    setMessage(null);
    try {
      const file = source === 'pdf' ? await pickPdf() : await pickImage(source);
      if (file) {
        setProof(file);
        setErrors(({ proof: _cleared, ...rest }) => rest);
      }
    } catch (err) {
      setMessage(err instanceof UploadError ? err.key : 'upload.errors.failed');
    }
  }

  async function submit() {
    const parsed = paymentSchema(todayIso()).safeParse(form);
    const nextErrors = parsed.success ? {} : fieldErrors(parsed.error);
    if (!proof) nextErrors.proof = 'money.errors.proofRequired';
    if (!parsed.success || !proof) {
      setErrors(nextErrors);
      setMessage('request.fixErrors');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const handle = await uploadShipmentFile({ file: proof, shipmentId, kind: 'payment_proof', onState: setUpload });
      const result = await handle.promise;
      if (result.phase !== 'done' || !result.documentId) {
        setMessage(result.errorKey ?? 'upload.errors.failed');
        return;
      }
      const error = await submitPayment(shipmentId, {
        method: parsed.data.method,
        payment_account_id: parsed.data.accountId,
        transaction_ref: parsed.data.transactionRef,
        amount_santim: parsed.data.amount,
        paid_on: parsed.data.paidOn,
        proof_id: result.documentId,
        idempotency_key: key,
      });
      if (error) setMessage(error);
    } catch (err) {
      setMessage(err instanceof UploadError ? err.key : 'upload.errors.failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.block}>
      {rejected && <FormMessage tone="error">{t('money.rejected', { reason: rejected.rejection_reason ?? '' })}</FormMessage>}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
        <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t('money.howToPay')}</Text>
        <View style={styles.between}>
          <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('money.amount')}</Text>
          <Text style={[styles.value, { color: theme.text, fontFamily: type.bodyBold }]}>{formatSantim(quote.total_santim)}</Text>
        </View>
        <View style={styles.between}>
          <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('money.reference')}</Text>
          <Text selectable style={[styles.value, { color: theme.text, fontFamily: type.bodyBold }]}>{reference}</Text>
        </View>
        <Text style={[styles.small, { color: theme.accentText, fontFamily: type.bodyMedium }]}>{t('money.useReference')}</Text>
        {accounts.map((a) => (
          <View key={a.id} style={[styles.account, { borderColor: theme.backgroundSelected }]}>
            <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.bodyMedium }]}>{t(`money.methods.${a.method}`)}</Text>
            <Text style={[styles.body, { color: theme.text, fontFamily: type.bodyBold }]}>{a.provider}</Text>
            <Text selectable style={[styles.body, { color: theme.text, fontFamily: type.body }]}>
              {a.account_name} · {a.account_number}
            </Text>
            {(a.instructions[lang] ?? a.instructions.en) && (
              <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{a.instructions[lang] ?? a.instructions.en}</Text>
            )}
          </View>
        ))}
      </View>

      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
        <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t('money.iPaid')}</Text>
        <ChoiceChips
          label={t('money.method')}
          options={PAYMENT_METHODS.map((m) => ({ value: m, label: t(`money.methods.${m}`) }))}
          value={form.method ? [form.method] : []}
          onChange={(v) => update('method', v[0] ?? '')}
          error={errors.method}
          errorText={errors.method ? t(errors.method) : undefined}
        />
        {form.method !== '' && shown.length > 0 && (
          <ChoiceChips label={t('money.paidTo')} options={shown.map((a) => ({ value: a.id, label: a.provider }))} value={form.accountId ? [form.accountId] : []} onChange={(v) => update('accountId', v[0] ?? '')} />
        )}
        <TextField label={t('money.txnRef')} hint={t('money.txnRefHint')} icon="receipt-outline" value={form.transactionRef} onChangeText={(v) => update('transactionRef', v)} error={errors.transactionRef} autoCapitalize="characters" autoCorrect={false} />
        <TextField label={t('money.amountPaid')} icon="cash-outline" keyboardType="decimal-pad" value={form.amount} onChangeText={(v) => update('amount', v)} error={errors.amount} />
        <DateField label={t('money.paidOn')} value={form.paidOn} onChange={(v) => update('paidOn', v)} error={errors.paidOn} />
        <Text style={[styles.label, { color: theme.text, fontFamily: type.bodyMedium }]}>{t('money.proof')}</Text>
        {proof ? (
          <View style={styles.between}>
            <Text numberOfLines={1} style={[styles.small, styles.flex, { color: theme.text, fontFamily: type.body }]}>{proof.name}</Text>
            <Button label={t('request.remove')} variant="ghost" size="md" fullWidth={false} onPress={() => setProof(null)} />
          </View>
        ) : (
          <View style={styles.row}>
            {Platform.OS !== 'web' && (
              <View style={styles.flex}>
                <Button label={t('upload.takePhoto')} icon="camera-outline" iconPosition="left" variant="outline" size="md" onPress={() => choose('camera')} />
              </View>
            )}
            <View style={styles.flex}>
              <Button label={t('upload.choosePhoto')} icon="images-outline" iconPosition="left" variant="outline" size="md" onPress={() => choose('library')} />
            </View>
            <View style={styles.flex}>
              <Button label={t('upload.choosePdf')} icon="document-outline" iconPosition="left" variant="outline" size="md" onPress={() => choose('pdf')} />
            </View>
          </View>
        )}
        {errors.proof && <Text style={[styles.small, { color: theme.danger, fontFamily: type.bodyMedium }]}>{t(errors.proof)}</Text>}
        {busy && upload && upload.phase !== 'done' && (
          <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
            {upload.phase === 'uploading' ? t('upload.uploading', { percent: upload.percent }) : upload.phase === 'waiting' ? t('upload.waiting') : t('upload.checking')}
          </Text>
        )}
        {message && <FormMessage tone="error">{t(message)}</FormMessage>}
        <Button label={t('money.send')} icon="send" loading={busy} onPress={submit} />
        <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>{t('money.notPaidYet')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14 },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  title: { fontSize: 17 },
  total: { fontSize: 34, letterSpacing: -0.5 },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 14 },
  value: { fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  flex: { flex: 1 },
  account: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 2 },
});
