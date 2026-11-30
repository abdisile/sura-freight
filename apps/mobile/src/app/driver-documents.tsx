import { Ionicons } from '@expo/vector-icons';
import { DRIVER_DOCUMENT_TYPES, type DriverDocumentType } from '@freight/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/curved-header';
import { SkeletonList } from '@/components/ui';
import { Button } from '@/components/button';
import { DateField } from '@/components/date-field';
import { FormMessage } from '@/components/form-message';
import { cardShadow, Palette } from '@/constants/theme';
import { useTypeface } from '@/constants/typography';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { lockReason } from '@/lib/driver-lock';
import { useLiveRefresh } from '@/lib/realtime';
import {
  documentExpired,
  loadDocuments,
  loadRegistration,
  type DriverDocument,
  type Documents,
} from '@/lib/driver-api';
import {
  pickImage,
  pickPdf,
  resumePendingUploads,
  uploadDriverDocument,
  UploadError,
  type PickedFile,
  type UploadHandle,
  type UploadState,
} from '@/lib/upload';
import { formatDay } from '@/components/booking-status';

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d;
};

type Source = 'camera' | 'library' | 'pdf';

/** Driver documents: licence, health certificate, vehicle registration (+ optional other). */
export default function DriverDocumentsScreen() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const userId = session?.user.id;

  const [docs, setDocs] = useState<Documents | null>(null);
  const [lockKey, setLockKey] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const editable = loaded && !lockKey;
  const [loadError, setLoadError] = useState(false);
  const [uploads, setUploads] = useState<Partial<Record<DriverDocumentType, UploadState>>>({});
  const handles = useRef<Partial<Record<DriverDocumentType, UploadHandle>>>({});

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const registration = await loadRegistration(userId);
      setDocs(registration.documents);
      setLockKey(lockReason(registration.profile.approval_status));
      setLoaded(true);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Accepted / not accepted decisions by staff appear immediately.
  useLiveRefresh(
    userId
      ? [
          { table: 'driver_documents', filter: `driver_id=eq.${userId}` },
          { table: 'driver_profiles', filter: `user_id=eq.${userId}` },
        ]
      : null,
    load,
  );

  const track = useCallback(
    (docType: DriverDocumentType, state: UploadState) => {
      setUploads((prev) => ({ ...prev, [docType]: state }));
      if (state.phase === 'done' && userId) {
        delete handles.current[docType];
        loadDocuments(userId)
          .then((next) => {
            setDocs(next);
            setUploads((prev) => ({ ...prev, [docType]: undefined }));
          })
          .catch(() => {});
      }
    },
    [userId],
  );

  // Continue uploads left unfinished earlier (e.g. the app was closed while offline).
  useEffect(() => {
    let active = true;
    resumePendingUploads('driver-document', (job, state) => {
      if (active) track(job.docType, state);
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [track]);

  async function start(docType: DriverDocumentType, source: Source, expiryDate: string | null) {
    setUploads((prev) => ({ ...prev, [docType]: undefined }));
    let file: PickedFile | null;
    try {
      file = source === 'pdf' ? await pickPdf() : await pickImage(source);
      if (!file) return;
      handles.current[docType] = await uploadDriverDocument({ file, docType, expiryDate, onState: (s) => track(docType, s) });
    } catch (err) {
      const errorKey = err instanceof UploadError ? err.key : 'upload.errors.failed';
      setUploads((prev) => ({ ...prev, [docType]: { phase: 'failed', percent: 0, errorKey } }));
    }
  }

  function cancel(docType: DriverDocumentType) {
    handles.current[docType]?.cancel();
    delete handles.current[docType];
    setUploads((prev) => ({ ...prev, [docType]: undefined }));
  }

  const types = docs ? [...docs.required, ...DRIVER_DOCUMENT_TYPES.filter((d) => !docs.required.includes(d))] : [];

  return (
    <Screen back title={t('driver.documents.title')} subtitle={t('driver.documents.subtitle')}>
      {!docs && !loadError && <SkeletonList count={2} />}
      {loadError && (
        <View style={styles.list}>
          <FormMessage tone="error">{t('errors.network')}</FormMessage>
          <Button label={t('onboarding.retry')} icon="refresh" onPress={load} />
        </View>
      )}
      {docs && lockKey && <FormMessage tone="info">{t(lockKey)}</FormMessage>}
      {docs && (
        <View style={styles.list}>
          {types.map((docType) => (
            <DocumentCard
              key={docType}
              docType={docType}
              required={docs.required.includes(docType)}
              doc={docs.latest[docType]}
              editable={editable}
              upload={uploads[docType]}
              onPick={(source, expiry) => start(docType, source, expiry)}
              onCancel={() => cancel(docType)}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

function DocumentCard({
  docType,
  required,
  doc,
  editable,
  upload,
  onPick,
  onCancel,
}: {
  docType: DriverDocumentType;
  required: boolean;
  doc: DriverDocument | undefined;
  editable: boolean;
  upload: UploadState | undefined;
  onPick: (source: Source, expiryDate: string | null) => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const type = useTypeface();
  const [expiry, setExpiry] = useState<string | null>(null);
  const [expiryError, setExpiryError] = useState(false);

  const expiryRequired = docType === 'driving_licence';
  const busy = upload && (upload.phase === 'uploading' || upload.phase === 'waiting' || upload.phase === 'checking');
  const expired = doc ? documentExpired(doc) : false;
  const statusKey = !doc ? 'none' : expired ? 'expired' : doc.status;
  const good = doc && !expired && doc.status === 'approved';
  const bad = !doc ? required : expired || doc.status === 'rejected';
  const formatDate = (iso: string) => formatDay(iso, i18n.language);
  // A usable document keeps its upload form folded away behind "Replace".
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const showForm = !doc || bad || replacingId === doc.id || upload?.phase === 'failed';

  const pick = (source: Source) => {
    if (expiryRequired && !expiry) {
      setExpiryError(true);
      return;
    }
    onPick(source, expiry);
  };

  const uploadText =
    upload?.phase === 'uploading'
      ? t('upload.uploading', { percent: upload.percent })
      : upload?.phase === 'waiting'
        ? t('upload.waiting')
        : upload?.phase === 'checking'
          ? t('upload.checking')
          : upload?.phase === 'done'
            ? t('upload.done')
            : null;

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }, cardShadow(theme)]}>
      <View style={styles.header}>
        <View style={[styles.icon, { backgroundColor: good ? theme.primary : theme.primaryFaint }]}>
          <Ionicons name={good ? 'checkmark' : 'document-text-outline'} size={18} color={good ? theme.onPrimary : theme.primary} />
        </View>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: theme.text, fontFamily: type.bodyBold }]}>{t(`driver.documents.types.${docType}`)}</Text>
          <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
            {t(required ? 'driver.documents.required' : 'driver.documents.optional')} · {t(`driver.documents.hints.${docType}`)}
          </Text>
        </View>
      </View>

      <View style={styles.statusRow}>
        <View style={[styles.dot, { backgroundColor: good ? theme.primary : bad ? theme.danger : theme.textSecondary }]} />
        <Text style={[styles.status, { color: bad ? theme.danger : theme.text, fontFamily: type.bodyMedium }]}>
          {t(`driver.documents.status.${statusKey}`)}
        </Text>
      </View>
      {doc && (
        <Text style={[styles.small, { color: theme.textSecondary, fontFamily: type.body }]}>
          {t('driver.documents.uploadedOn', { date: formatDate(doc.created_at) })}
          {doc.expiry_date ? ` · ${t('driver.documents.expires', { date: formatDate(doc.expiry_date) })}` : ''}
        </Text>
      )}
      {doc?.status === 'rejected' && doc.review_note && (
        <Text style={[styles.small, { color: theme.text, fontFamily: type.body }]}>{doc.review_note}</Text>
      )}

      {busy || upload?.phase === 'done' ? (
        <View style={styles.progressBlock}>
          <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
            <View style={[styles.fill, { width: `${upload!.phase === 'uploading' ? upload!.percent : 100}%` }]} />
          </View>
          <View style={styles.statusRow}>
            {upload!.phase === 'waiting' && <Ionicons name="cloud-offline-outline" size={16} color={theme.textSecondary} />}
            <Text style={[styles.small, styles.flex, { color: theme.textSecondary, fontFamily: type.body }]}>{uploadText}</Text>
            {busy && <Button label={t('upload.cancel')} variant="ghost" size="md" fullWidth={false} onPress={onCancel} />}
          </View>
        </View>
      ) : editable && !showForm ? (
        <Button label={t('driver.documents.replace')} icon="refresh" iconPosition="left" variant="ghost" size="md" fullWidth={false} onPress={() => setReplacingId(doc?.id ?? null)} />
      ) : (
        editable && (
          <View style={styles.actions}>
            <DateField
              label={t(expiryRequired ? 'driver.documents.expiry' : 'driver.documents.expiryOptional')}
              value={expiry}
              minimumDate={tomorrow()}
              onChange={(iso) => {
                setExpiry(iso);
                setExpiryError(false);
              }}
              error={expiryError ? 'upload.errors.expiryRequired' : undefined}
            />
            {upload?.phase === 'failed' && upload.errorKey && upload.errorKey !== 'cancelled' && (
              <FormMessage tone="error">{t(upload.errorKey)}</FormMessage>
            )}
            <View style={styles.buttons}>
              {Platform.OS !== 'web' && (
                <Button label={t('upload.takePhoto')} icon="camera-outline" iconPosition="left" variant="secondary" size="md" onPress={() => pick('camera')} />
              )}
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button label={t('upload.choosePhoto')} icon="images-outline" iconPosition="left" variant="outline" size="md" onPress={() => pick('library')} />
                </View>
                <View style={styles.flex}>
                  <Button label={t('upload.choosePdf')} icon="document-outline" iconPosition="left" variant="outline" size="md" onPress={() => pick('pdf')} />
                </View>
              </View>
            </View>
          </View>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 14 },
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  title: { fontSize: 16 },
  small: { fontSize: 13, lineHeight: 18 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  status: { fontSize: 14 },
  progressBlock: { gap: 8 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: Palette.brand600 },
  actions: { gap: 12, marginTop: 4 },
  buttons: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
});
