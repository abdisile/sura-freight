'use client';

import { useCallback, useEffect, useState } from 'react';

import { AdminShell } from '@/components/admin/AdminShell';
import { NotificationRow, useStaffInbox } from '@/components/admin/StaffInbox';
import { FilterTabs } from '@/components/app/DataTable';
import { EmptyState, Notice } from '@/components/app/ui';
import { useAdminSession } from '@/lib/admin-session';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import { loadStaffNotifications, type StaffNotification } from '@/lib/staff-notifications';

type Filter = 'all' | 'unread';

/**
 * Every notification for the signed-in staff member (the newest 100), unread first in the count.
 * Opening one marks it as read and goes to its booking or driver; "Mark all as read" clears the
 * rest. Only their own notifications exist here (row security), and only for the steps their
 * permissions allow (the database decides who is told).
 */
export default function StaffNotificationsPage() {
  const { t } = useT();
  const session = useAdminSession();
  const userId = session.status === 'ready' ? session.userId : null;
  const { unread, open, markAllRead } = useStaffInbox();
  const [items, setItems] = useState<StaffNotification[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(() => {
    loadStaffNotifications(100).then(
      (list) => {
        setItems(list);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    if (userId) load();
  }, [userId, load]);
  useLiveRefresh(userId ? [{ table: 'notifications', filter: `user_id=eq.${userId}` }] : null, load);

  const shown = items ? (filter === 'unread' ? items.filter((n) => !n.read_at) : items) : null;
  const markOne = (n: StaffNotification) => {
    const at = new Date().toISOString();
    setItems((list) => list?.map((x) => (x.id === n.id && !x.read_at ? { ...x, read_at: at } : x)) ?? list);
    open(n);
  };

  return (
    <AdminShell
      title={t('notifications.title')}
      subtitle={t('admin.inbox.subtitle')}
      actions={
        <button
          type="button"
          disabled={!unread}
          onClick={() => {
            const at = new Date().toISOString();
            setItems((list) => list?.map((x) => (x.read_at ? x : { ...x, read_at: at })) ?? list);
            markAllRead();
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-semibold text-ink-2 transition-colors hover:border-brand-500 hover:text-brand-600 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line disabled:hover:text-ink-2"
        >
          {t('admin.inbox.markAllRead')}
        </button>
      }
    >
      {failed && <Notice tone="error">{t('errors.network')}</Notice>}
      <section aria-label={t('notifications.title')} className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <FilterTabs
            label={t('notifications.title')}
            value={filter}
            onChange={setFilter}
            options={[
              { key: 'all', label: t('admin.inbox.all'), count: items?.length },
              { key: 'unread', label: t('admin.inbox.unread'), count: items ? items.filter((n) => !n.read_at).length : undefined },
            ]}
          />
        </div>
        {!shown && !failed && (
          <div className="grid gap-2 p-4" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="skeleton block h-14" />
            ))}
          </div>
        )}
        {shown && shown.length === 0 && (
          <div className="p-4 sm:p-6">
            <EmptyState icon="bell" title={t(filter === 'unread' ? 'admin.inbox.noneUnread' : 'admin.inbox.emptyTitle')} body={t('admin.inbox.emptyBody')} />
          </div>
        )}
        {shown && shown.length > 0 && (
          <ul className="divide-y divide-line">
            {shown.map((n) => (
              <li key={n.id}>
                <NotificationRow n={n} onOpen={markOne} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminShell>
  );
}
