'use client';

import { canEdit, detailsComplete, documentsComplete, loadRegistration, submitForReview, type Registration } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { Button, Card, IconTile, Loading, Notice, StatCard, StatusChip } from '@/components/app/ui';
import { PageHero, UserShell } from '@/components/app/UserShell';
import { Icon, type IconName } from '@/components/icons';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';
import { useUserSession } from '@/lib/user-session';

type Counts = { jobs: number | null; bids: number | null; active: number | null; done: number | null };

/** Counts of the driver's own work. Row security returns only jobs they may see and their own bids and jobs. */
async function loadCounts(): Promise<Counts> {
  const supabase = createClient();
  const head = { count: 'exact' as const, head: true };
  const [jobs, bids, active, done] = await Promise.all([
    supabase.from('job_posts').select('id', head).eq('status', 'open').gt('bid_deadline', new Date().toISOString()),
    supabase.from('bids').select('id', head).eq('status', 'submitted'),
    supabase.from('assignments').select('id', head).eq('status', 'active'),
    supabase.from('assignments').select('id', head).eq('status', 'completed'),
  ]);
  return { jobs: jobs.count ?? 0, bids: bids.count ?? 0, active: active.count ?? 0, done: done.count ?? 0 };
}

/** Driver website home: approval status, registration checklist and their work at a glance. Staff decisions appear live. */
export default function DriverStatusPage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const name = session.status === 'ready' ? session.name.split(' ')[0] : '';
  const [data, setData] = useState<Registration | null>(null);
  const [counts, setCounts] = useState<Counts>({ jobs: null, bids: null, active: null, done: null });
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
    loadCounts().then(setCounts, () => {});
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
          { table: 'assignments', filter: `driver_id=eq.${userId}` },
          { table: 'bids', filter: `driver_id=eq.${userId}` },
          { table: 'job_posts' },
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

  const steps: { key: string; done: boolean; href: string; icon: IconName }[] = data
    ? [
        { key: 'details', done: detailsComplete(data.profile), href: '/driver/details', icon: 'user' },
        { key: 'vehicle', done: !!data.vehicle, href: '/driver/vehicle', icon: 'truck' },
        { key: 'documents', done: documentsComplete(data.documents), href: '/driver/documents', icon: 'file' },
      ]
    : [];
  const status = data?.profile.approval_status;
  const doneSteps = steps.filter((s) => s.done).length;

  return (
    <UserShell
      role="driver"
      active="/driver"
      path="/driver"
      hero={
        status ? (
          <PageHero
            eyebrow={name ? t('web.hello', { name }) : t('web.helloAnon')}
            title={t(`driver.status.${status}`)}
            body={t(`driver.statusBody.${status}`)}
            aside={<ProgressRing done={status === 'approved' ? steps.length : doneSteps} total={steps.length} label={t('web.driverHome.progress', { done: doneSteps, total: steps.length })} />}
          >
            {status === 'approved' ? (
              <Link href={`/${lang}/driver/jobs`} className="btn btn-sun">
                <Icon name="search" size={18} />
                {t('web.driverHome.findJobs')}
              </Link>
            ) : (
              canEdit(status) && (
                <a href="#registration" className="btn btn-sun">
                  {t('web.driverHome.continue')}
                  <Icon name="arrowRight" size={18} className="btn-arrow" />
                </a>
              )
            )}
          </PageHero>
        ) : undefined
      }
    >
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!data && !failed && <Loading rows={4} />}
      {data && status && (
        <>
          <div className="mt-6 grid grid-cols-4 gap-3 sm:gap-4">
            <IconTile icon="search" label={t('nav.driver.jobs')} href={`/${lang}/driver/jobs`} badge={counts.jobs ?? 0} />
            <IconTile icon="list" label={t('nav.driver.bids')} href={`/${lang}/driver/bids`} delay={60} />
            <IconTile icon="truck" label={t('nav.driver.deliveries')} href={`/${lang}/driver/deliveries`} badge={counts.active ?? 0} delay={120} />
            <IconTile icon="file" label={t('driver.steps.documents')} href={`/${lang}/driver/documents`} delay={180} />
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard icon="route" label={t('web.driverHome.statJobs')} value={counts.jobs} href={`/${lang}/driver/jobs`} />
            <StatCard icon="hourglass" tone="sun" label={t('web.driverHome.statBids')} value={counts.bids} href={`/${lang}/driver/bids`} delay={60} />
            <StatCard icon="truck" label={t('web.driverHome.statActive')} value={counts.active} href={`/${lang}/driver/deliveries`} delay={120} />
            <StatCard icon="checkCircle" tone="ink" label={t('web.driverHome.statDone')} value={counts.done} delay={180} />
          </div>

          <div id="registration" className="mt-6 grid scroll-mt-24 gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <Card title={t('web.driverHome.checklist')} action={<StatusChip status={status}>{t(`driver.status.${status}`)}</StatusChip>}>
              <div className="flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-brand-50" aria-hidden>
                  <div className="h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-400 transition-[width] duration-700" style={{ width: `${(doneSteps / steps.length) * 100}%` }} />
                </div>
                <span className="num text-sm font-semibold text-muted">{t('web.driverHome.progress', { done: doneSteps, total: steps.length })}</span>
              </div>
              <ul className="grid gap-3">
                {steps.map((step, i) => (
                  <li key={step.key} className="animate-rise" style={{ animationDelay: `${i * 70}ms` }}>
                    <Link href={`/${lang}${step.href}`} className="flex items-center gap-3 rounded-2xl border border-line p-3.5 transition hover:border-brand-500 hover:bg-brand-50/50 sm:gap-4 sm:p-4">
                      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl sm:h-12 sm:w-12 ${step.done ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-600'}`}>
                        <Icon name={step.done ? 'check' : step.icon} size={22} strokeWidth={step.done ? 3 : 2} />
                      </span>
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <span className="font-semibold text-ink">{t(`driver.steps.${step.key}`)}</span>
                          <StatusChip status={step.done ? 'approved' : 'draft'}>{t(step.done ? 'driver.stepDone' : 'driver.stepTodo')}</StatusChip>
                        </span>
                        <span className="text-sm text-muted">{t(`driver.steps.${step.key}Hint`)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {message && <Notice tone={message.tone}>{message.text}</Notice>}
              {canEdit(status) && (
                <Button busy={busy} disabled={!steps.every((s) => s.done)} onClick={submit} className="py-3">
                  {t('driver.submit')}
                </Button>
              )}
            </Card>

            <div className="grid content-start gap-5">
              {data.profile.review_note && status === 'changes_requested' && (
                <section className="animate-rise rounded-2xl border border-sun/50 bg-sun-100 p-5">
                  <p className="flex items-center gap-2 font-display font-semibold text-ink">
                    <Icon name="message" size={18} />
                    {t('driver.reviewNote')}
                  </p>
                  <p className="mt-2 text-sm text-ink-2">{data.profile.review_note}</p>
                </section>
              )}
              <Card title={t('nav.customer.support')}>
                <p className="text-sm text-muted">{t('web.support.short')}</p>
                <Link href={`/${lang}/support`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline">
                  {t('nav.customer.support')}
                  <Icon name="arrowRight" size={15} />
                </Link>
              </Card>
            </div>
          </div>
        </>
      )}
    </UserShell>
  );
}

/** Circular progress for the hero (decorative; the same number is in the checklist). */
function ProgressRing({ done, total, label }: { done: number; total: number; label: string }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid h-32 w-32 place-items-center" aria-hidden title={label}>
      <svg viewBox="0 0 110 110" className="absolute inset-0 -rotate-90">
        <circle cx="55" cy="55" r={r} fill="none" stroke="rgb(255 255 255 / 0.2)" strokeWidth="10" />
        <circle
          cx="55"
          cy="55"
          r={r}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * done) / Math.max(total, 1)}
          className="stroke-sun transition-[stroke-dashoffset] duration-1000"
        />
      </svg>
      <span className="num text-2xl font-bold text-white">
        {done}/{total}
      </span>
    </div>
  );
}
