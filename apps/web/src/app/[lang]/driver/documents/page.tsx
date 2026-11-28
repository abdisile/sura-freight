'use client';

import { DRIVER_DOCUMENT_TYPES, todayIso, type DriverDocumentType } from '@freight/shared';
import { canEdit, documentExpired, loadRegistration, type Registration } from '@freight/shared/api';
import { useCallback, useEffect, useState } from 'react';

import { Button, Card, Field, Loading, Notice, Pill } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { formatDay } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { uploadFile, UploadError } from '@/lib/upload';
import { useUserSession } from '@/lib/user-session';

/** Driver website: licence, health certificate, vehicle registration (+ other). Decisions appear live. */
export default function DriverDocumentsPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [data, setData] = useState<Registration | null>(null);

  const load = useCallback(() => {
    if (userId) loadRegistration(userId).then(setData, () => {});
  }, [userId]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(userId ? [{ table: 'driver_documents', filter: `driver_id=eq.${userId}` }, { table: 'driver_profiles', filter: `user_id=eq.${userId}` }] : null, load);

  const editable = data ? canEdit(data.profile.approval_status) : false;
  const types = data ? [...data.documents.required, ...DRIVER_DOCUMENT_TYPES.filter((d) => !data.documents.required.includes(d))] : [];

  return (
    <UserShell role="driver" active="/driver" path="/driver/documents" title={t('driver.documents.title')}>
      <p className="mb-5 text-muted">{t('driver.documents.subtitle')}</p>
      {!data && <Loading />}
      {data && !editable && <Notice tone="info">{t('driver.details.locked')}</Notice>}
      {data && userId && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {types.map((type) => (
            <DocumentCard key={type} userId={userId} type={type} required={data.documents.required.includes(type)} doc={data.documents.latest[type]} editable={editable} lang={lang} onUploaded={load} />
          ))}
        </div>
      )}
    </UserShell>
  );
}

function DocumentCard({
  userId,
  type,
  required,
  doc,
  editable,
  lang,
  onUploaded,
}: {
  userId: string;
  type: DriverDocumentType;
  required: boolean;
  doc: Registration['documents']['latest'][DriverDocumentType];
  editable: boolean;
  lang: string;
  onUploaded: () => void;
}) {
  const { t } = useT();
  const [file, setFile] = useState<File | null>(null);
  const [expiry, setExpiry] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const expired = doc ? documentExpired(doc) : false;
  const status = !doc ? 'none' : expired ? 'expired' : doc.status;

  async function upload() {
    if (!file) {
      setError('money.errors.proofRequired');
      return;
    }
    if (type === 'driving_licence' && !expiry) {
      setError('upload.errors.expiryRequired');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await uploadFile('driver-documents', `${userId}/${type}`, file, { docType: type, expiryDate: expiry || null });
      setFile(null);
      setExpiry('');
      onUploaded();
    } catch (err) {
      setError(err instanceof UploadError ? err.key : 'upload.errors.failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title={
        <span className="flex items-center justify-between gap-3">
          {t(`driver.documents.types.${type}`)}
          <Pill strong={status === 'approved'}>{t(`driver.documents.status.${status}`)}</Pill>
        </span>
      }
    >
      <p className="text-sm text-muted">
        {t(required ? 'driver.documents.required' : 'driver.documents.optional')} · {t(`driver.documents.hints.${type}`)}
      </p>
      {doc && (
        <p className="text-sm text-muted">
          {t('driver.documents.uploadedOn', { date: formatDay(doc.created_at, lang) })}
          {doc.expiry_date ? ` · ${t('driver.documents.expires', { date: formatDay(doc.expiry_date, lang) })}` : ''}
        </p>
      )}
      {doc?.status === 'rejected' && doc.review_note && <p className="text-sm">“{doc.review_note}”</p>}
      {editable && (
        <>
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm file:mr-3 file:rounded-full file:border-0 file:bg-foreground/[0.08] file:px-4 file:py-2 file:font-semibold" />
          <Field label={t(type === 'driving_licence' ? 'driver.documents.expiry' : 'driver.documents.expiryOptional')} type="date" min={todayIso()} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
          {error && <Notice tone="error">{t(error)}</Notice>}
          <Button variant={doc ? 'ghost' : 'primary'} busy={busy} onClick={upload}>
            {t(doc ? 'driver.documents.replace' : 'web.upload')}
          </Button>
        </>
      )}
    </Card>
  );
}
