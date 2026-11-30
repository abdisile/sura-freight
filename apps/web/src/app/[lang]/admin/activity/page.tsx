'use client';

import { formatSantim } from '@freight/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { DataTable, type Column } from '@/components/app/DataTable';
import { EmptyState, Notice } from '@/components/app/ui';
import { Icon } from '@/components/icons';
import { useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { createClient } from '@/lib/supabase/client';
import { formatMoment } from '@/lib/format';

const PAGE = 50;
const ENTITIES = ['all', 'shipments', 'driver_profiles', 'driver_documents', 'payments', 'payouts', 'job_posts', 'app_settings'] as const;

type Row = {
  id: number;
  at: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  reason: string | null;
  details: Record<string, unknown>;
};
type Filters = { entity: (typeof ENTITIES)[number]; action: string; from: string };

async function fetchActivity(filters: Filters, pages: number): Promise<{ rows: (Row & { actor: string })[]; more: boolean }> {
  const supabase = createClient();
  let query = supabase
    .from('audit_log')
    .select('id, at, actor_id, actor_role, action, entity, entity_id, reason, details')
    .order('at', { ascending: false })
    .range(0, pages * PAGE);
  if (filters.entity !== 'all') query = query.eq('entity', filters.entity);
  if (filters.action.trim()) query = query.ilike('action', `%${filters.action.trim()}%`);
  if (filters.from) query = query.gte('at', new Date(`${filters.from}T00:00:00`).toISOString());
  const { data, error } = await query;
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const ids = [...new Set(rows.map((r) => r.actor_id).filter(Boolean) as string[])];
  const { data: people } = ids.length ? await supabase.from('profiles').select('id, full_name').in('id', ids) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string) || '—']));
  return {
    rows: rows.slice(0, pages * PAGE).map((r) => ({ ...r, actor: r.actor_id ? (names.get(r.actor_id) ?? '—') : '—' })),
    more: rows.length > pages * PAGE,
  };
}

/** Staff: who did what and when (audit log), newest first, with filters. Live. */
export default function AdminActivityPage() {
  const { lang, t } = useT();
  const session = useAdminSession();
  const ready = session.status === 'ready';
  const [filters, setFilters] = useState<Filters>({ entity: 'all', action: '', from: '' });
  const [pages, setPages] = useState(1);
  const [result, setResult] = useState<{ rows: (Row & { actor: string })[]; more: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useLiveRefresh(ready ? [{ table: 'shipments' }, { table: 'driver_profiles' }, { table: 'payments' }, { table: 'payouts' }] : null, () => setVersion((v) => v + 1));

  useEffect(() => {
    if (!ready) return;
    let active = true;
    fetchActivity(filters, pages).then(
      (next) => active && (setResult(next), setFailed(false)),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [ready, filters, pages, version]);
  const link = (r: Row) =>
    r.entity === 'shipments' && r.entity_id
      ? `/${lang}/admin/shipments/${r.entity_id}`
      : r.entity === 'driver_profiles' && r.entity_id
        ? `/${lang}/admin/drivers/${r.entity_id}`
        : null;
  const summary = (d: Record<string, unknown>) =>
    Object.entries(d ?? {})
      .filter(([, v]) => v !== null && typeof v !== 'object')
      .slice(0, 4)
      // Money is stored in santim: show it in birr.
      .map(([k, v]) => `${k}: ${typeof v === 'number' && /amount|price|fee|advance|received|total|balance/.test(k) ? formatSantim(v) : v}`)
      .join(' · ');

  type Entry = Row & { actor: string };
  const fieldClass = 'w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none transition placeholder:text-muted focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15';
  const columns: Column<Entry>[] = [
    { key: 'when', header: t('admin.activity.when'), cell: (r) => <span className="whitespace-nowrap text-muted">{formatMoment(r.at, lang)}</span> },
    {
      key: 'action',
      header: t('admin.activity.action'),
      mobile: 'title',
      cell: (r) => <span className="rounded-md bg-wash px-1.5 py-0.5 font-mono text-xs text-ink">{r.action}</span>,
    },
    {
      key: 'who',
      header: t('admin.activity.who'),
      cell: (r) => (
        <span className="text-ink-2">
          {r.actor}
          {r.actor_role && <span className="block text-xs text-muted">{t(`role.${r.actor_role}`, { defaultValue: r.actor_role })}</span>}
        </span>
      ),
    },
    {
      key: 'what',
      header: t('admin.activity.what'),
      className: 'min-w-[16rem]',
      cell: (r) => {
        const href = link(r);
        const name = (r.details?.reference as string) ?? t(`admin.activity.entities.${r.entity}`, { defaultValue: r.entity });
        return (
          <span className="block text-left">
            {href ? (
              <Link href={href} className="font-semibold text-ink hover:text-brand-600">
                {name}
              </Link>
            ) : (
              <span className="font-semibold text-ink">{t(`admin.activity.entities.${r.entity}`, { defaultValue: r.entity })}</span>
            )}
            {r.reason && <span className="block text-xs text-ink-2">“{r.reason}”</span>}
            {summary(r.details) && <span className="block text-xs text-muted">{summary(r.details)}</span>}
          </span>
        );
      },
    },
  ];

  return (
    <AdminShell active="activity" title={t('admin.activity.title')} subtitle={t('admin.activity.subtitle')} path="/activity">
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      <DataTable
        label={t('admin.activity.title')}
        toolbar={
          <div className="mr-auto grid w-full gap-3 sm:grid-cols-3 lg:w-auto">
            <label className="grid gap-1 text-xs font-semibold text-muted">
              {t('admin.activity.area')}
              <select
                value={filters.entity}
                onChange={(e) => {
                  setPages(1);
                  setFilters({ ...filters, entity: e.target.value as Filters['entity'] });
                }}
                className={fieldClass}
              >
                {ENTITIES.map((e) => (
                  <option key={e} value={e}>
                    {t(`admin.activity.entities.${e}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-muted">
              {t('admin.activity.action')}
              <input
                value={filters.action}
                onChange={(e) => {
                  setPages(1);
                  setFilters({ ...filters, action: e.target.value });
                }}
                placeholder={t('admin.activity.actionHint')}
                className={fieldClass}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-muted">
              {t('admin.activity.from')}
              <input
                type="date"
                value={filters.from}
                onChange={(e) => {
                  setPages(1);
                  setFilters({ ...filters, from: e.target.value });
                }}
                className={fieldClass}
              />
            </label>
          </div>
        }
        rows={result?.rows ?? null}
        columns={columns}
        rowKey={(r) => String(r.id)}
        paginate={false}
        skeletonRows={8}
        footer={
          result?.more ? (
            <button
              type="button"
              onClick={() => setPages((p) => p + 1)}
              className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-sm font-semibold text-ink-2 transition hover:border-brand-500 hover:text-brand-600"
            >
              <Icon name="chevronDown" size={16} />
              {t('admin.activity.more')}
            </button>
          ) : undefined
        }
        empty={<EmptyState icon="activity" title={t('admin.activity.empty')} />}
      />
    </AdminShell>
  );
}
