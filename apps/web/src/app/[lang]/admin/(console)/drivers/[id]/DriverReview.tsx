'use client';

import Link from 'next/link';
import { LANGUAGE_NAMES, fallbackErrorKey, isLanguage } from '@freight/shared';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';
import { SUPABASE_URL } from '@/lib/supabase/env';
import { formatDay } from '@/lib/format';

type Status = 'draft' | 'pending' | 'changes_requested' | 'approved' | 'suspended' | 'rejected';
type DocStatus = 'pending_scan' | 'pending_review' | 'approved' | 'rejected';

type DriverDoc = {
  id: string;
  doc_type: string;
  status: DocStatus;
  mime_type: string;
  size_bytes: number;
  expiry_date: string | null;
  review_note: string | null;
  created_at: string;
};

type Data = {
  profile: { full_name: string | null; phone: string | null; preferred_language: string; created_at: string };
  driver: {
    approval_status: Status;
    licence_number: string | null;
    licence_expiry: string | null;
    driving_experience_years: number | null;
    freight_experience: string | null;
    familiar_regions: string[];
    familiar_routes: string | null;
    emergency_contact_name: string | null;
    emergency_contact_relationship: string | null;
    emergency_contact_phone: string | null;
    review_note: string | null;
    submitted_at: string | null;
    approval_checklist: Record<string, boolean>;
  };
  vehicle: Record<string, string | number | null> | null;
  documents: DriverDoc[];
  checklist: string[];
};

const ACTIONS: Record<Status, ('approve' | 'request_changes' | 'reject' | 'suspend')[]> = {
  draft: [],
  pending: ['approve', 'request_changes', 'reject'],
  changes_requested: [],
  approved: ['suspend'],
  suspended: ['approve'],
  rejected: [],
};

const DOC_ORDER = ['driving_licence', 'health_certificate', 'vehicle_registration', 'other'];

const today = () => new Date().toISOString().slice(0, 10);

/** Staff review of one driver: details, vehicle, documents (audited viewer), checklist, decision. */
export function DriverReview() {
  const { id } = useParams<{ id: string }>();
  const { lang, t } = useT();
  const session = useAdminSession();
  const [data, setData] = useState<Data | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [viewer, setViewer] = useState<{ docId: string; url: string; mime: string } | null>(null);
  const [docNotes, setDocNotes] = useState<Record<string, string>>({});

  const apply = useCallback((next: Data) => {
    setData(next);
    setChecks(next.driver.approval_checklist ?? {});
    setLoadFailed(false);
  }, []);
  const load = useCallback(() => fetchReview(id).then(apply), [id, apply]);

  // Live: new uploads, the driver's edits and other staff decisions appear without reloading.
  // Unsaved checklist ticks are kept.
  useLiveRefresh(
    session.status === 'ready'
      ? [
          { table: 'driver_profiles', filter: `user_id=eq.${id}` },
          { table: 'driver_documents', filter: `driver_id=eq.${id}` },
          { table: 'vehicles', filter: `driver_id=eq.${id}` },
        ]
      : null,
    () => {
      fetchReview(id).then(
        (next) => {
          setData(next);
          setLoadFailed(false);
        },
        () => {},
      );
    },
  );

  useEffect(() => {
    if (session.status !== 'ready') return;
    fetchReview(id).then(apply, () => setLoadFailed(true));
  }, [session.status, id, apply]);

  const formatDate = (iso: string | null) => (iso ? formatDay(iso, lang) : '—');

  function explain(error: { code?: string; hint?: string; details?: string; message?: string }) {
    if (error.code === '42501') return t('admin.review.errors.notAllowed');
    if (error.hint === 'note_required') return t('admin.review.errors.noteRequired');
    if (error.hint === 'invalid_transition') return t('admin.review.errors.invalidTransition');
    if (error.hint === 'pending_scan') return t('admin.review.errors.pendingScan');
    if (error.hint === 'not_ready') {
      const items = (error.details ?? '')
        .split(',')
        .filter(Boolean)
        .map((item) => (item.startsWith('check_') ? t(`admin.checklist.${item.slice(6)}`) : t(`driver.documents.types.${item.slice(4)}`)));
      return t('admin.review.errors.notReady', { items: items.join(', ') });
    }
    return t(fallbackErrorKey(error));
  }

  async function openDocument(doc: DriverDoc) {
    setBusy(`view-${doc.id}`);
    setMessage(null);
    const { data: result, error } = await createClient().functions.invoke<{ path: string; mimeType: string }>('document-url', {
      body: { documentId: doc.id, purpose: 'driver review' },
    });
    setBusy(null);
    if (error || !result) {
      setMessage({ tone: 'error', text: t('admin.review.errors.viewFailed') });
      return;
    }
    setViewer({ docId: doc.id, url: `${SUPABASE_URL.replace(/\/+$/, '')}${result.path}`, mime: result.mimeType });
  }

  async function reviewDocument(doc: DriverDoc, decision: 'approved' | 'rejected') {
    setBusy(`${decision}-${doc.id}`);
    setMessage(null);
    const { error } = await createClient().rpc('admin_review_document', {
      p_document_id: doc.id,
      p_decision: decision,
      p_note: docNotes[doc.id] ?? null,
    });
    setBusy(null);
    if (error) setMessage({ tone: 'error', text: explain(error) });
    else await load().catch(() => setLoadFailed(true));
  }

  async function decide(action: string) {
    setBusy(action);
    setMessage(null);
    const { error } = await createClient().rpc('admin_review_driver', {
      p_driver_id: id,
      p_action: action,
      p_note: note.trim() || null,
      p_checklist: checks,
    });
    setBusy(null);
    if (error) {
      setMessage({ tone: 'error', text: explain(error) });
      return;
    }
    setNote('');
    setMessage({ tone: 'success', text: t(`admin.review.done.${action}`) });
    await load().catch(() => setLoadFailed(true));
  }

  const title = data?.profile.full_name || t('admin.drivers.title');
  const status = data?.driver.approval_status;

  // Newest document of each type first, then older uploads.
  const latestIds = new Set<string>();
  const seen = new Set<string>();
  for (const doc of data?.documents ?? []) {
    if (!seen.has(doc.doc_type)) {
      seen.add(doc.doc_type);
      latestIds.add(doc.id);
    }
  }

  return (
    <AdminShell
      active="drivers"
      title={title}
      subtitle={status ? t(`admin.drivers.statuses.${status}`) : undefined}
      crumb={data?.profile.full_name || undefined}
    >
      <Link href={`/${lang}/admin/drivers`} className="text-sm text-muted hover:text-current">
        ← {t('admin.drivers.title')}
      </Link>

      {loadFailed && <p role="alert" className="mt-6 text-sm text-danger">{t('errors.network')}</p>}
      {!data && !loadFailed && <p className="mt-6 text-sm text-muted" aria-busy="true">…</p>}

      {data && (
        <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="grid content-start gap-6">
            <Card title={t('admin.review.person')}>
              <Item label={t('admin.drivers.phone')} value={data.profile.phone} />
              <Item label={t('admin.review.language')} value={isLanguage(data.profile.preferred_language) ? LANGUAGE_NAMES[data.profile.preferred_language] : data.profile.preferred_language} />
              <Item label={t('admin.review.joined')} value={formatDate(data.profile.created_at)} />
              <Item label={t('admin.drivers.submitted')} value={formatDate(data.driver.submitted_at)} />
            </Card>
            <Card title={t('admin.review.details')}>
              <Item label={t('driver.details.licenceNumber')} value={data.driver.licence_number} />
              <Item
                label={t('driver.details.licenceExpiry')}
                value={formatDate(data.driver.licence_expiry)}
                warn={!!data.driver.licence_expiry && data.driver.licence_expiry <= today()}
              />
              <Item label={t('driver.details.experienceYears')} value={data.driver.driving_experience_years?.toString()} />
              <Item label={t('driver.details.freightExperience')} value={data.driver.freight_experience} />
              <Item label={t('driver.details.regions')} value={data.driver.familiar_regions.map((r) => t(`region.${r}`)).join(', ')} />
              <Item label={t('driver.details.routes')} value={data.driver.familiar_routes} />
              <Item
                label={t('driver.details.emergencyTitle')}
                value={[data.driver.emergency_contact_name, data.driver.emergency_contact_relationship, data.driver.emergency_contact_phone].filter(Boolean).join(' · ')}
              />
            </Card>
            <Card title={t('admin.review.vehicle')}>
              {data.vehicle ? (
                <>
                  <Item label={t('driver.vehicle.category')} value={t(`vehicleCategory.${data.vehicle.category_code}`)} />
                  <Item label={t('driver.vehicle.brand')} value={`${data.vehicle.brand} ${data.vehicle.model}`} />
                  <Item label={t('driver.vehicle.plate')} value={data.vehicle.plate_number as string} />
                  <Item label={t('driver.vehicle.capacity')} value={`${Number(data.vehicle.capacity_kg).toLocaleString()} kg`} />
                  <Item
                    label={t('admin.review.cargoSpace')}
                    value={
                      data.vehicle.cargo_length_cm
                        ? `${data.vehicle.cargo_length_cm} × ${data.vehicle.cargo_width_cm} × ${data.vehicle.cargo_height_cm} cm`
                        : null
                    }
                  />
                  <Item label={t('driver.vehicle.odometer')} value={`${Number(data.vehicle.odometer).toLocaleString()} ${data.vehicle.odometer_unit}`} />
                </>
              ) : (
                <p className="text-sm text-muted">—</p>
              )}
            </Card>
          </div>

          <div className="grid content-start gap-6">
            <Card title={t('driver.documents.title')}>
              <p className="-mt-1 mb-2 text-xs text-muted">{t('admin.review.viewerNotice')}</p>
              {data.documents.length === 0 && <p className="text-sm text-muted">—</p>}
              <ul className="grid gap-3">
                {data.documents.map((doc) => {
                  const latest = latestIds.has(doc.id);
                  const expired = !!doc.expiry_date && doc.expiry_date <= today();
                  return (
                    <li key={doc.id} className={`rounded-xl border border-line p-3 ${latest ? '' : 'opacity-60'}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold">
                            {t(`driver.documents.types.${doc.doc_type}`)}
                            {!latest && <span className="ml-2 text-xs font-normal text-muted">({t('admin.review.older')})</span>}
                          </p>
                          <p className="text-xs text-muted">
                            {formatDate(doc.created_at)} · {doc.mime_type === 'application/pdf' ? 'PDF' : t('admin.review.photo')} ·{' '}
                            {Math.max(1, Math.round(doc.size_bytes / 1024))} KB
                            {doc.expiry_date && (
                              <span className={expired ? 'text-danger' : ''}> · {t('driver.documents.expires', { date: formatDate(doc.expiry_date) })}</span>
                            )}
                          </p>
                        </div>
                        <StatusChip label={t(`driver.documents.status.${expired ? 'expired' : doc.status}`)} tone={doc.status} />
                      </div>
                      {doc.review_note && <p className="mt-2 text-xs">“{doc.review_note}”</p>}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <SmallButton onClick={() => openDocument(doc)} disabled={!!busy || doc.status === 'pending_scan'}>
                          {t('admin.review.view')}
                        </SmallButton>
                        {latest && doc.status !== 'pending_scan' && (
                          <>
                            <SmallButton onClick={() => reviewDocument(doc, 'approved')} disabled={!!busy || doc.status === 'approved'} accent>
                              {t('admin.review.approveDocument')}
                            </SmallButton>
                            <input
                              aria-label={t('admin.review.rejectReason')}
                              placeholder={t('admin.review.rejectReason')}
                              value={docNotes[doc.id] ?? ''}
                              onChange={(e) => setDocNotes((prev) => ({ ...prev, [doc.id]: e.target.value }))}
                              className="min-w-0 flex-1 rounded-full border border-line bg-transparent px-3 py-1.5 text-sm placeholder:text-muted"
                            />
                            <SmallButton onClick={() => reviewDocument(doc, 'rejected')} disabled={!!busy || doc.status === 'rejected'}>
                              {t('admin.review.rejectDocument')}
                            </SmallButton>
                          </>
                        )}
                      </div>
                      {viewer?.docId === doc.id && (
                        <div className="mt-3 overflow-hidden rounded-xl border border-line bg-canvas">
                          {viewer.mime === 'application/pdf' ? (
                            <iframe title={t(`driver.documents.types.${doc.doc_type}`)} src={viewer.url} className="h-[480px] w-full bg-white" />
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element -- short-lived private URL, not optimisable
                            <img src={viewer.url} alt={t(`driver.documents.types.${doc.doc_type}`)} className="max-h-[480px] w-full object-contain" />
                          )}
                          <div className="flex justify-between px-3 py-2 text-xs text-muted">
                            <span>{t('admin.review.linkExpires')}</span>
                            <button type="button" onClick={() => setViewer(null)} className="font-semibold text-current">
                              {t('admin.review.close')}
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>

            <Card title={t('admin.review.decision')}>
              {data.driver.review_note && (
                <p className="mb-3 text-sm">
                  <span className="text-muted">{t('driver.reviewNote')}:</span> {data.driver.review_note}
                </p>
              )}
              <fieldset className="grid gap-2" disabled={status !== 'pending' && status !== 'suspended'}>
                <legend className="mb-2 text-sm text-muted">{t('admin.review.checklist')}</legend>
                {data.checklist.map((item) => (
                  <label key={item} className="flex items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={!!checks[item]}
                      onChange={(e) => setChecks((prev) => ({ ...prev, [item]: e.target.checked }))}
                      className="h-4 w-4 accent-brand-600"
                    />
                    {t(`admin.checklist.${item}`)}
                  </label>
                ))}
              </fieldset>
              {ACTIONS[status!].length > 0 ? (
                <>
                  <label className="mt-5 block text-sm text-muted" htmlFor="review-note">
                    {t('admin.review.note')}
                  </label>
                  <textarea
                    id="review-note"
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={t('admin.review.notePlaceholder')}
                    className="mt-2 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15 placeholder:text-muted"
                  />
                  <div className="mt-3 flex flex-wrap gap-2">
                    {ACTIONS[status!].map((action) => (
                      <button
                        key={action}
                        type="button"
                        disabled={!!busy}
                        onClick={() => decide(action)}
                        className={`rounded-full px-5 py-2 text-sm font-semibold disabled:opacity-50 ${
                          action === 'approve' ? 'bg-primary text-white' : 'border border-line hover:bg-brand-50'
                        }`}
                      >
                        {busy === action ? '…' : t(`admin.review.actions.${action}`)}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="mt-4 text-sm text-muted">{t('admin.review.noActions')}</p>
              )}
              {message && (
                <p role={message.tone === 'error' ? 'alert' : 'status'} className={`mt-4 text-sm ${message.tone === 'error' ? 'text-danger' : ''}`}>
                  {message.text}
                </p>
              )}
            </Card>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

/** Everything staff need to review one driver. RLS lets only MFA-verified admins read it. */
async function fetchReview(id: string): Promise<Data> {
  const supabase = createClient();
  const [profile, driver, vehicle, documents, checklist] = await Promise.all([
    supabase.from('profiles').select('full_name, phone, preferred_language, created_at').eq('id', id).single(),
    supabase.from('driver_profiles').select('*').eq('user_id', id).single(),
    supabase.from('vehicles').select('*').eq('driver_id', id).maybeSingle(),
    supabase.from('driver_documents').select('id, doc_type, status, mime_type, size_bytes, expiry_date, review_note, created_at').eq('driver_id', id).order('created_at', { ascending: false }),
    supabase.from('app_settings').select('value').eq('key', 'driver_approval.checklist').single(),
  ]);
  const error = profile.error ?? driver.error ?? vehicle.error ?? documents.error ?? checklist.error;
  if (error) throw error;
  const next: Data = {
    profile: profile.data as Data['profile'],
    driver: driver.data as Data['driver'],
    vehicle: vehicle.data as Data['vehicle'],
    // Licence, health certificate, registration, other; newest first within each type.
    documents: ((documents.data ?? []) as DriverDoc[]).sort(
      (a, b) => DOC_ORDER.indexOf(a.doc_type) - DOC_ORDER.indexOf(b.doc_type) || b.created_at.localeCompare(a.created_at),
    ),
    checklist: (checklist.data?.value as string[]) ?? [],
  };
  return next;
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card animate-rise p-5">
      <h2 className="mb-4 font-display text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Item({ label, value, warn }: { label: string; value: string | null | undefined; warn?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-3 border-t border-line py-2 text-sm first:border-t-0">
      <span className="text-muted">{label}</span>
      <span className={`break-words ${warn ? 'text-danger' : ''}`}>{value || '—'}</span>
    </div>
  );
}

function StatusChip({ label, tone }: { label: string; tone: DocStatus }) {
  const style = tone === 'approved' ? 'bg-success-100 text-success-ink' : tone === 'rejected' ? 'border border-danger/50 text-danger' : 'bg-brand-50';
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${style}`}>{label}</span>;
}

function SmallButton({ children, onClick, disabled, accent }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; accent?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-full px-3 py-1.5 text-sm font-semibold disabled:opacity-40 ${accent ? 'bg-primary text-white' : 'border border-line hover:bg-brand-50'}`}
    >
      {children}
    </button>
  );
}
