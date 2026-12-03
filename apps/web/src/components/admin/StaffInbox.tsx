'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { Icon } from '@/components/icons';
import { formatMoment } from '@/lib/format';
import { useT } from '@/lib/i18n-client';
import { useLiveRefresh } from '@/lib/realtime';
import {
  countUnreadNotifications,
  loadStaffNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  shipmentIdByReference,
  staffNotificationHref,
  staffNotificationIcon,
  type StaffNotification,
} from '@/lib/staff-notifications';

/*
 * The staff member's notifications, kept by the console frame (so the count survives moving between
 * pages) and updated live: Supabase Realtime tells the frame when one of their own rows changes
 * (row security applies to Realtime too), and the frame reads the list again. The bell, the menu
 * badge and the notifications page all use this one copy.
 */

type Inbox = {
  /** The newest notifications (null while loading). */
  latest: StaffNotification[] | null;
  unread: number;
  failed: boolean;
  reload: () => void;
  /** Marks one as read (at once on screen, then in the database) and opens its booking or driver. */
  open: (n: StaffNotification) => void;
  markAllRead: () => void;
};

const InboxContext = createContext<Inbox | null>(null);
const LATEST = 8;

/** `userId` is null until the staff session is confirmed: nothing is loaded before that. */
export function StaffInboxProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const { lang } = useT();
  const router = useRouter();
  const [latest, setLatest] = useState<StaffNotification[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(() => {
    Promise.all([loadStaffNotifications(LATEST), countUnreadNotifications()]).then(
      ([items, count]) => {
        setLatest(items);
        setUnread(count);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    if (userId) reload();
  }, [reload, userId]);
  useLiveRefresh(userId ? [{ table: 'notifications', filter: `user_id=eq.${userId}` }] : null, reload);

  const open = useCallback(
    (n: StaffNotification) => {
      if (!n.read_at) {
        const at = new Date().toISOString();
        setLatest((list) => list?.map((x) => (x.id === n.id ? { ...x, read_at: at } : x)) ?? list);
        setUnread((u) => Math.max(0, u - 1));
        void markNotificationRead(n.id);
      }
      const href = staffNotificationHref(lang, n);
      if (href) router.push(href);
      else if (n.params.reference) {
        void shipmentIdByReference(n.params.reference).then((id) => id && router.push(`/${lang}/admin/shipments/${id}`));
      }
    },
    [lang, router],
  );

  const markAllRead = useCallback(() => {
    const at = new Date().toISOString();
    setLatest((list) => list?.map((x) => (x.read_at ? x : { ...x, read_at: at })) ?? list);
    setUnread(0);
    void markAllNotificationsRead().then(reload);
  }, [reload]);

  const value = useMemo(() => ({ latest, unread, failed, reload, open, markAllRead }), [latest, unread, failed, reload, open, markAllRead]);
  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>;
}

export function useStaffInbox(): Inbox {
  const inbox = useContext(InboxContext);
  if (!inbox) throw new Error('useStaffInbox outside the staff console');
  return inbox;
}

/** The text of a staff notification, from its translation key and its reference or job code. */
export function useNotificationText() {
  const { t } = useT();
  return (n: StaffNotification) => t(n.i18n_key, { ...n.params, statusLabel: n.params.status ? t(`admin.shipments.statuses.${n.params.status}`) : '' });
}

/** One notification row (bell panel and notifications page). */
export function NotificationRow({ n, onOpen, compact = false }: { n: StaffNotification; onOpen: (n: StaffNotification) => void; compact?: boolean }) {
  const { lang } = useT();
  const text = useNotificationText();
  return (
    <button
      type="button"
      onClick={() => onOpen(n)}
      className={`flex w-full items-start gap-3 text-left transition-colors hover:bg-hover ${compact ? 'rounded-lg px-3 py-2.5' : 'px-5 py-4'}`}
    >
      <span className={`relative mt-0.5 grid shrink-0 place-items-center rounded-lg ${compact ? 'h-8 w-8' : 'h-10 w-10'} ${n.read_at ? 'bg-wash text-muted' : 'bg-brand-50 text-brand-600'}`}>
        <Icon name={staffNotificationIcon(n)} size={compact ? 16 : 18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm leading-snug ${n.read_at ? 'text-ink-2' : 'font-semibold text-ink'}`}>{text(n)}</span>
        <span className="mt-0.5 block text-xs text-muted">{formatMoment(n.created_at, lang)}</span>
      </span>
      {!n.read_at && <span aria-hidden className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" />}
    </button>
  );
}

/**
 * The bell in the staff top bar: the unread count, and a panel with the newest notifications, "Mark
 * all as read" and a link to all of them. Escape or a click outside closes it; so does opening one.
 */
export function StaffBell() {
  const { lang, t } = useT();
  const { latest, unread, open: openItem, markAllRead, failed } = useStaffInbox();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useLayoutEffect(() => () => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const label = unread ? t('notifications.unread', { count: unread }) : t('notifications.title');
  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((o) => !o)}
        className={`relative grid h-10 w-10 place-items-center rounded-full transition-colors hover:bg-hover hover:text-ink ${open ? 'bg-hover text-ink' : 'text-ink-2'}`}
      >
        <Icon name="bell" size={19} />
        {unread > 0 && (
          <span className="num absolute right-0.5 top-0.5 min-w-[1.15rem] rounded-full bg-primary px-1 text-center text-[11px] font-semibold leading-[1.15rem] text-white ring-2 ring-surface">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          id={panelId}
          role="region"
          aria-label={t('notifications.title')}
          className="pop-menu fixed inset-x-3 top-[4.25rem] z-50 rounded-xl border border-line bg-surface shadow-lift sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[24rem]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <p className="font-display text-sm font-semibold text-ink">
              {t('notifications.title')}
              {unread > 0 && <span className="num ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700">{unread}</span>}
            </p>
            <button
              type="button"
              disabled={!unread}
              onClick={markAllRead}
              className="rounded-md px-2 py-1 text-xs font-semibold text-brand-600 transition-colors hover:bg-brand-50 disabled:cursor-default disabled:text-muted disabled:hover:bg-transparent"
            >
              {t('admin.inbox.markAllRead')}
            </button>
          </div>
          <div className="max-h-[min(26rem,calc(100dvh-12rem))] overflow-y-auto p-1.5">
            {failed && <p className="px-3 py-6 text-center text-sm text-danger">{t('errors.network')}</p>}
            {!failed && latest === null && (
              <div className="grid gap-1.5 p-1.5" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="skeleton block h-12" />
                ))}
              </div>
            )}
            {latest && latest.length === 0 && (
              <div className="grid justify-items-center gap-2 px-4 py-8 text-center">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-wash text-muted">
                  <Icon name="bell" size={18} />
                </span>
                <p className="text-sm font-semibold text-ink">{t('admin.inbox.emptyTitle')}</p>
                <p className="text-xs text-muted">{t('admin.inbox.emptyBody')}</p>
              </div>
            )}
            {latest && latest.length > 0 && (
              <ul className="grid gap-0.5">
                {latest.map((n) => (
                  <li key={n.id}>
                    <NotificationRow
                      n={n}
                      compact
                      onOpen={(item) => {
                        setOpen(false);
                        openItem(item);
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="border-t border-line p-1.5">
            <Link
              href={`/${lang}/admin/notifications`}
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-brand-600 transition-colors hover:bg-brand-50"
            >
              {t('admin.inbox.viewAll')}
              <Icon name="arrowRight" size={15} />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
