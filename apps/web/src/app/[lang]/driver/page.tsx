'use client';

import { canEdit, detailsComplete, documentsComplete, loadRegistration, submitForReview, type Registration } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { Button, Card, Loading, Notice, Pill } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { useUserSession } from '@/lib/user-session';

/** Driver website: approval status and the registration checklist. Staff decisions appear live. */
export default function DriverStatusPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [data, setData] = useState<Registration | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const load = useCallback(() => {
    if (!userId) return;
    loadRegistration(userId).then(
      (r) => {
        setData(r);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, [userId]);
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(
    userId
      ? [
          { table: 'driver_profiles', filter: `user_id=eq.${userId}` },
          { table: 'driver_documents', filter: `driver_id=eq.${userId}` },
          { table: 'vehicles', filter: `driver_id=eq.${userId}` },
        ]
      : null,
    load,
  );

  async function submit() {
    setBusy(true);
    setMessage(null);
    const result = await submitForReview();
    setBusy(false);
    if (!result) {
      setMessage({ tone: 'success', text: t('driver.submitted') });
      load();
      return;
    }
    const items = (result.items ?? []).map((i) => t(`driver.missing.${i}`)).join(', ');
    setMessage({ tone: 'error', text: t(result.key, { items }) });
  }

  const steps = data
    ? [
        { key: 'details', done: detailsComplete(data.profile), href: '/driver/details' },
        { key: 'vehicle', done: !!data.vehicle, href: '/driver/vehicle' },
        { key: 'documents', done: documentsComplete(data.documents), href: '/driver/documents' },
      ]
    : [];
  const status = data?.profile.approval_status;

  return (
    <UserShell role="driver" active="/driver" path="/driver" title={t('nav.driver.status')}>
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!data && !failed && <Loading />}
      {data && status && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title={<span className="flex items-center gap-3">{t(`driver.status.${status}`)}</span>}>
            <p className="text-muted">{t(`driver.statusBody.${status}`)}</p>
            {data.profile.review_note && status === 'changes_requested' && (
              <p className="rounded-xl border border-line p-3 text-sm">
                <span className="text-muted">{t('driver.reviewNote')}: </span>
                {data.profile.review_note}
              </p>
            )}
            {status === 'approved' && (
              <Link href={`/${lang}/driver/jobs`} className="font-semibold text-coral underline-offset-2 hover:underline">
                {t('nav.driver.jobs')} →
              </Link>
            )}
          </Card>
          <Card>
            <ul className="grid divide-y divide-line">
              {steps.map((step) => (
                <li key={step.key}>
                  <Link href={`/${lang}${step.href}`} className="flex items-center gap-3 py-3 hover:opacity-80">
                    <span className={`grid h-9 w-9 place-items-center rounded-full ${step.done ? 'bg-coral text-navy' : 'bg-foreground/[0.08]'}`}>{step.done ? '✓' : '•'}</span>
                    <span className="grid flex-1">
                      <span className="font-semibold">{t(`driver.steps.${step.key}`)}</span>
                      <span className="text-sm text-muted">{t(`driver.steps.${step.key}Hint`)}</span>
                    </span>
                    <Pill strong={step.done}>{t(step.done ? 'driver.stepDone' : 'driver.stepTodo')}</Pill>
                  </Link>
                </li>
              ))}
            </ul>
            {message && <Notice tone={message.tone}>{message.text}</Notice>}
            {canEdit(status) && (
              <Button busy={busy} disabled={!steps.every((s) => s.done)} onClick={submit}>
                {t('driver.submit')}
              </Button>
            )}
          </Card>
        </div>
      )}
    </UserShell>
  );
}
