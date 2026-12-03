'use client';

import Link from 'next/link';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { SignOutDialog, type SignOutHandle } from '@/components/app/SignOutButton';
import { Avatar } from '@/components/app/ui';
import { BrandMark, Icon, type IconName } from '@/components/icons';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { ThemeMenu } from '@/components/ThemeMenu';
import { useModalDialog } from '@/components/useModalDialog';
import { useT } from '@/lib/i18n-client';

/*
 * The signed-in frame for every role (customer, driver, staff): a sidebar with the navigation (a
 * drawer on phones and tablets), a top bar with the breadcrumb, theme, language, any extra buttons
 * (the bell) and the account menu, and the page on a quiet canvas. It lives in each area's layout,
 * so it stays mounted while people move between pages: only the page inside <main> changes.
 * Solid surfaces only: white with hairline borders in the light theme, charcoal in the dark one.
 * Signing out always asks first (SignOutDialog). What each person may see is decided by the
 * database (row security); the frames keep their own redirects.
 */

export type DashNavItem = { key: string; href: string; label: string; icon: IconName; active: boolean; badge?: number };
export type DashNavGroup = { key: string; label?: string; items: DashNavItem[] };
export type Crumb = { label: string; href?: string };
export type AccountItem = { key: string; href: string; label: string; icon: IconName };

export function DashboardFrame({
  roleLabel,
  nav,
  cta,
  user,
  accountItems = [],
  onSignOut,
  crumbs,
  switcherPath,
  extras,
  wide = false,
  children,
}: {
  roleLabel: string;
  nav: DashNavGroup[];
  /** A prominent action at the top of the sidebar (customers: new request). */
  cta?: { href: string; label: string; icon: IconName; active: boolean };
  /** Null while the session is still being checked (the frame shows placeholders meanwhile). */
  user: { name: string; email: string } | null;
  accountItems?: AccountItem[];
  onSignOut: () => Promise<void>;
  crumbs: Crumb[];
  /** Path after /[lang], for the language menu. */
  switcherPath: string;
  /** Extra top bar buttons (the notifications bell). */
  extras?: ReactNode;
  /** Staff pages hold wide tables. */
  wide?: boolean;
  children: ReactNode;
}) {
  const { lang, t } = useT();
  const signOut = useRef<SignOutHandle>(null);
  const { dialog, trigger, open, show, close, onKeyDown, onClick } = useModalDialog();
  const drawerTitle = useId();

  const sidebar = (inDrawer: boolean) => (
    <div className="flex h-full flex-col px-3 pb-3 pt-4">
      <div className="flex items-center justify-between gap-2 px-2">
        <Link href={`/${lang}`} onClick={inDrawer ? close : undefined} className="flex min-w-0 items-center gap-2.5 rounded-lg py-1">
          <BrandMark size={34} />
          <span className="min-w-0">
            <span id={inDrawer ? drawerTitle : undefined} className="block truncate font-display text-[15px] font-bold leading-tight text-ink">
              {t('app.name')}
            </span>
            <span className="block truncate text-xs font-medium text-muted">{roleLabel}</span>
          </span>
        </Link>
        {inDrawer && (
          <button
            type="button"
            onClick={close}
            aria-label={t('web.shell.closeMenu')}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-hover hover:text-ink"
          >
            <Icon name="x" size={18} />
          </button>
        )}
      </div>

      {cta && (
        <Link
          href={cta.href}
          aria-current={cta.active ? 'page' : undefined}
          onClick={inDrawer ? close : undefined}
          className="mx-1 mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 font-display text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
        >
          <Icon name={cta.icon} size={16} strokeWidth={2.5} />
          {cta.label}
        </Link>
      )}

      <nav aria-label={roleLabel} className="mt-5 grid flex-1 content-start gap-5 overflow-y-auto">
        {nav.map((group) =>
          group.items.length ? (
            <div key={group.key}>
              {group.label && <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{group.label}</p>}
              <ul className="grid gap-0.5">
                {group.items.map((item) => (
                  <li key={item.key}>
                    <Link href={item.href} aria-current={item.active ? 'page' : undefined} onClick={inDrawer ? close : undefined} className="sidebar-link">
                      <Icon name={item.icon} size={18} />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {!!item.badge && <span className="num min-w-5 rounded-full bg-primary px-1.5 text-center text-[11px] font-semibold leading-5 text-white">{item.badge > 99 ? '99+' : item.badge}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null,
        )}
      </nav>

      {!user ? (
        <div className="mt-3 flex items-center gap-3 border-t border-line px-2 pt-3" aria-hidden>
          <span className="skeleton h-[34px] w-[34px] rounded-full" />
          <span className="grid flex-1 gap-1.5">
            <span className="skeleton block h-3 w-24" />
            <span className="skeleton block h-2.5 w-32" />
          </span>
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-3 border-t border-line px-2 pt-3">
          <Avatar name={user.name || user.email} size={34} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">{user.name || user.email}</span>
            <span className="block truncate text-xs text-muted">{user.email}</span>
          </span>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={t('auth.signOut')}
            onClick={(event) => {
              const button = event.currentTarget;
              if (inDrawer) close();
              signOut.current?.open(inDrawer ? trigger.current : button);
            }}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-danger-100 hover:text-danger"
          >
            <Icon name="logout" size={17} />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen flex-1 bg-wash">
      <div className="sidebar hidden w-64 shrink-0 border-r border-line lg:block">
        <aside className="sticky top-0 h-screen">{sidebar(false)}</aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="topbar sticky top-0 z-30 border-b border-line">
          <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
            <button
              ref={trigger}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={open}
              aria-label={t('web.shell.openMenu')}
              onClick={show}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-hover hover:text-ink lg:hidden"
            >
              <Icon name="menu" size={20} />
            </button>
            <Link href={`/${lang}`} aria-label={t('app.name')} className="shrink-0 lg:hidden">
              <BrandMark size={30} />
            </Link>
            <Breadcrumbs crumbs={crumbs} />
            <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
              <ThemeMenu tone="ghost" />
              <LanguageSwitcher current={lang} path={switcherPath} label={t('language.label')} tone="ghost" />
              {extras}
              {user ? (
                <AccountMenu user={user} roleLabel={roleLabel} items={accountItems} onSignOut={(button) => signOut.current?.open(button)} />
              ) : (
                <span aria-hidden className="skeleton ml-1 h-8 w-8 rounded-full" />
              )}
            </div>
          </div>
        </header>

        <main id="content" className={`mx-auto w-full min-w-0 flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8 ${wide ? 'max-w-[88rem]' : 'max-w-6xl'}`}>
          {children}
        </main>
      </div>

      <dialog ref={dialog} aria-labelledby={drawerTitle} onKeyDown={onKeyDown} onClick={onClick} className="drawer sidebar lock-scroll">
        {sidebar(true)}
      </dialog>
      <SignOutDialog ref={signOut} onSignOut={onSignOut} />
    </div>
  );
}

function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  const { t } = useT();
  return (
    <nav aria-label={t('web.shell.breadcrumb')} className="hidden min-w-0 sm:block">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={`${i}-${c.label}`} className={`flex min-w-0 items-center gap-1.5 ${last ? '' : 'shrink-0 max-md:hidden'}`}>
              {i > 0 && <Icon name="chevronRight" size={14} className="shrink-0 text-muted" />}
              {last ? (
                <span aria-current="page" className="truncate font-semibold text-ink">
                  {c.label}
                </span>
              ) : c.href ? (
                <Link href={c.href} className="truncate text-muted transition-colors hover:text-ink">
                  {c.label}
                </Link>
              ) : (
                <span className="truncate text-muted">{c.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * The avatar button and its menu: who is signed in, shortcuts, and sign out. Keyboard: Enter, Space
 * or ArrowDown open it on the first item; arrows, Home and End move; Escape closes it and returns to
 * the button; Tab leaves; a click outside closes it.
 */
function AccountMenu({
  user,
  roleLabel,
  items,
  onSignOut,
}: {
  user: { name: string; email: string };
  roleLabel: string;
  items: AccountItem[];
  onSignOut: (returnTo: HTMLElement | null) => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // Closes if the frame is ever hidden (a page kept alive in the background).
  useLayoutEffect(() => () => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const entries = [...(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const at = entries.findIndex((el) => el === document.activeElement);
    const move = (to: number) => {
      e.preventDefault();
      entries[(to + entries.length) % entries.length]?.focus();
    };
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (e.key === 'ArrowDown') move(at + 1);
    else if (e.key === 'ArrowUp') move(at - 1);
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(entries.length - 1);
    else if (e.key === 'Tab') setOpen(false);
  }

  const itemClass = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink-2 outline-none transition-colors hover:bg-hover hover:text-ink focus-visible:bg-hover';
  return (
    <div ref={root} className="relative" onKeyDown={open ? onMenuKey : undefined}>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('web.shell.accountMenu')}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className="ml-1 flex items-center gap-2 rounded-full p-1 transition-colors hover:bg-hover sm:pr-2.5"
      >
        <Avatar name={user.name || user.email} size={32} />
        <span className="hidden max-w-[10rem] truncate text-sm font-semibold text-ink md:inline">{user.name || user.email}</span>
        <Icon name="chevronDown" size={14} className={`hidden text-muted transition-transform sm:block ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label={t('web.shell.accountMenu')} className="pop-menu absolute right-0 z-50 mt-2 w-72 rounded-xl border border-line bg-surface p-1.5 shadow-lift">
          <div className="flex items-center gap-3 rounded-lg px-3 py-3">
            <Avatar name={user.name || user.email} size={38} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-ink">{user.name || user.email}</span>
              <span className="block truncate text-xs text-muted">{user.email}</span>
              <span className="mt-1 inline-block rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-700">{roleLabel}</span>
            </span>
          </div>
          {items.length > 0 && (
            <div className="my-1 grid gap-0.5 border-t border-line pt-1.5">
              {items.map((item) => (
                <Link key={item.key} href={item.href} role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
                  <Icon name={item.icon} size={17} className="text-muted" />
                  {item.label}
                </Link>
              ))}
            </div>
          )}
          <div className="mt-1 border-t border-line pt-1.5">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="dialog"
              onClick={() => {
                setOpen(false);
                onSignOut(button.current);
              }}
              className={`${itemClass} hover:bg-danger-100 hover:text-danger focus-visible:bg-danger-100`}
            >
              <Icon name="logout" size={17} />
              {t('auth.signOut')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** The page's title row: optional back link, title, subtitle, and actions on the right. */
export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } | null }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-brand-600">
            <Icon name="arrowLeft" size={16} />
            {back.label}
          </Link>
        )}
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.7rem]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-3xl text-sm text-muted sm:text-[15px]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** What the content area shows while a page's code or data is on its way (loading.tsx). */
export function ContentSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-6">
      <div className="grid gap-2">
        <span className="skeleton block h-8 w-64 max-w-full" />
        <span className="skeleton block h-4 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="skeleton block h-28" />
        ))}
      </div>
      <span className="skeleton block h-72" />
    </div>
  );
}

/** The full-screen wait before anyone is known to be signed in (first visit only). */
export function FrameLoading() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-wash" aria-busy="true">
      <span className="animate-pulse">
        <BrandMark size={44} />
      </span>
    </main>
  );
}
