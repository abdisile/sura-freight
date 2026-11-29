'use client';

import { canEdit, detailsComplete, documentsComplete, loadRegistration, submitForReview, type Registration } from '@freight/shared/api';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

import { Countdown } from '@/components/app/Countdown';
import { HeroSearchLink, HomeHeader, ListRow, QuickActions, SummaryCard } from '@/components/app/home';
import { Button, Card, EmptyState, Loading, Notice, SectionTitle, StatusChip } from '@/components/app/ui';
import { UserShell } from '@/components/app/UserShell';
import { Icon, type IconName } from '@/components/icons';
import { useNowEverySecond } from '@/lib/clock';
import { useT } from '@/lib/i18n-client';
import { loadBoard, type BoardJob } from '@/lib/job-board';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';
import { useUserSession } from '@/lib/user-session';

type Counts = { jobs: number | null; bids: number | null; active: number | null };
const LATEST = 5;

/** Counts of the driver's own work. Row security returns only jobs they may see and their own bids and jobs. */
async function loadCounts(): Promise<Counts> {
  const supabase = createClient();
  const head = { count: 'exact' as const, head: true };
  const [jobs, bids, active] = await Promise.all([
    supabase.from('job_posts').select('id', head).eq('status', 'open').gt('bid_deadline', new Date().toISOString()),
    supabase.from('bids').select('id', head).eq('status', 'submitted'),
    supabase.from('assignments').select('id', head).eq('status', 'active'),
  ]);
  return { jobs: jobs.count ?? 0, bids: bids.count ?? 0, active: active.count ?? 0 };
}

/**
 * Driver home, like the app: greeting header (an "Approved driver" badge once approved), one summary
 * card, quick actions and the latest jobs as compact rows. Until approval, the registration checklist
 * takes the jobs' place. Staff decisions and new jobs appear live.
 */
export default function DriverHomePage() {
  const { lang, t } = useT();
  const session = useUserSession();
  const userId = session.status === 'ready' && session.role === 'driver' ? session.userId : null;
  const [data, setData] = useState<Registration | null>(null);
  const [counts, setCounts] = useState<Counts>({ jobs: null, bids: null, active: null });
  const [board, setBoard] = useState<{ jobs: BoardJob[]; bidJobIds: Set<string> } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const now = useNowEverySecond();

  const load = useCallback(() => {
    if (!userId) return;
    loadRegistration(userId).then(
      (r) => {
        setData(r);
        setFailed(false);
        if (r.profile.approval_status === 'approved') loadBoard().then(setBoard, () => {});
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
  const approved = status === 'approved';
  const doneSteps = steps.filter((s) => s.done).length;
  const latest = (board?.jobs ?? [])
    .filter((j) => !now || new Date(j.bid_deadline).getTime() > now)
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, LATEST);

  return (
    <UserShell
      role="driver"
      active="/driver"
      path="/driver"
      bellInHero
      hero={
        <HomeHeader>
          {approved ? (
            <>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 py-1.5 pl-1.5 pr-3.5 text-sm font-semibold text-white ring-1 ring-white/25">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-success text-white">
                  <Icon name="check" size={14} strokeWidth={3} />
                </span>
                {t('web.home.approvedDriver')}
              </span>
              <h1 className="mt-3 font-display text-xl font-bold leading-snug text-white sm:text-2xl">{t('web.home.driverHeadline')}</h1>
              <HeroSearchLink href={`/${lang}/driver/jobs`} label={t('web.home.driverSearch')} icon="search" />
            </>
          ) : status ? (
            <>
              <h1 className="font-display text-xl font-bold leading-snug text-white sm:text-2xl">{t(`driver.status.${status}`)}</h1>
              <p className="mt-2 text-sm text-white/85 sm:text-base">{t(`driver.statusBody.${status}`)}</p>
              {canEdit(status) && (
                <a href="#registration" className="btn btn-sun mt-4">
                  {t('web.driverHome.continue')}
                  <Icon name="arrowRight" size={18} className="btn-arrow" />
                </a>
              )}
            </>
          ) : null}
        </HomeHeader>
      }
    >
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      {!data && !failed && <Loading rows={3} />}
      {data && status && (
        <>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
            <SummaryCard
              label={t('web.home.summary')}
              stats={[
                { label: t('web.driverHome.statJobs'), value: counts.jobs },
                { label: t('web.driverHome.statBids'), value: counts.bids },
                { label: t('web.driverHome.statActive'), value: counts.active },
              ]}
            />
            <QuickActions
              label={t('web.home.quickActions')}
              items={[
                { href: `/${lang}/driver/jobs`, label: t('nav.driver.jobs'), icon: 'search', tint: 'blue' },
                { href: `/${lang}/driver/bids`, label: t('nav.driver.bids'), icon: 'list', tint: 'amber', badge: counts.bids ?? 0 },
                { href: `/${lang}/driver/deliveries`, label: t('nav.driver.deliveries'), icon: 'truck', tint: 'green', badge: counts.active ?? 0 },
                { href: `/${lang}/driver/documents`, label: t('driver.steps.documents'), icon: 'file', tint: 'aqua' },
              ]}
            />
          </div>

          {approved ? (
            <section className="mt-8">
              <SectionTitle
                action={
                  <Link href={`/${lang}/driver/jobs`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
                    {t('web.home.seeAll')}
                    <Icon name="arrowRight" size={15} />
                  </Link>
                }
              >
                {t('web.home.latestJobs')}
              </SectionTitle>
              {!board && <Loading rows={2} />}
              {board && latest.length === 0 && <EmptyState icon="search" title={t('jobs.emptyTitle')} body={t('jobs.emptyBody')} />}
              {latest.length > 0 && (
                <ul className="card divide-y divide-line overflow-hidden">
                  {latest.map((job) => (
                    <li key={job.id}>
                      <ListRow
                        href={`/${lang}/driver/jobs/${job.id}`}
                        icon="route"
                        status="open"
                        title={
                          <>
                            {job.pickup_city} <span className="text-brand-500">→</span> {job.delivery_city}
                          </>
                        }
                        detail={`${job.goods_summary} · ${Number(job.weight_kg).toLocaleString()} kg`}
                        chip={
                          <>
                            <Countdown deadline={job.bid_deadline} now={now} />
                            {board?.bidJobIds.has(job.id) && <StatusChip status="pending">{t('jobs.youBid')}</StatusChip>}
                          </>
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <div id="registration" className="mt-8 grid scroll-mt-24 gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <Card title={t('web.driverHome.checklist')} action={<StatusChip status={status}>{t(`driver.status.${status}`)}</StatusChip>}>
                <div className="flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-brand-50" aria-hidden>
                    <div className="h-full rounded-full bg-gradient-to-r from-brand-600 to-aqua-500 transition-[width] duration-700" style={{ width: `${(doneSteps / steps.length) * 100}%` }} />
                  </div>
                  <span className="num text-sm font-semibold text-muted">{t('web.driverHome.progress', { done: doneSteps, total: steps.length })}</span>
                </div>
                <ul className="grid gap-3">
                  {steps.map((step) => (
                    <li key={step.key}>
                      <Link href={`/${lang}${step.href}`} className="flex items-center gap-3 rounded-2xl border border-line p-3.5 transition hover:border-brand-500 hover:bg-brand-50/50 sm:gap-4 sm:p-4">
                        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl sm:h-12 sm:w-12 ${step.done ? 'bg-primary text-white' : 'bg-brand-50 text-brand-600'}`}>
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
          )}
        </>
      )}
    </UserShell>
  );
}
