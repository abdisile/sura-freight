'use client';

import { useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';

import { Icon } from '@/components/icons';
import { useT } from '@/lib/i18n-client';

export type SignOutHandle = {
  /** Opens the confirmation; focus goes back to `returnTo` when it closes. */
  open: (returnTo?: HTMLElement | null) => void;
};

/**
 * Every sign-out asks first, in a modal dialog (native <dialog>: the rest of the page is inert while
 * it is open). Focus starts on Cancel and stays inside the dialog (Tab and Shift+Tab wrap); Escape,
 * Cancel or a click outside closes it, and focus returns to the control that opened it. Opened from a
 * button (SignOutButton) or from a menu item (the account menu), which is gone by the time it closes.
 */
export function SignOutDialog({ ref, onSignOut }: { ref: Ref<SignOutHandle>; onSignOut: () => Promise<void> | void }) {
  const { t } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const bodyId = useId();

  useImperativeHandle(ref, () => ({
    open(target) {
      returnTo.current = target ?? null;
      dialog.current?.showModal();
    },
  }));

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    const restore = () => returnTo.current?.focus();
    d.addEventListener('close', restore);
    return () => d.removeEventListener('close', restore);
  }, []);

  function trapFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab' || !dialog.current) return;
    const focusable = [...dialog.current.querySelectorAll<HTMLElement>('button:not([disabled])')];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function confirm() {
    setBusy(true);
    try {
      await onSignOut();
    } finally {
      setBusy(false);
      dialog.current?.close();
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onKeyDown={trapFocus}
      // A click on the dimmed backdrop lands on the <dialog> itself, not on its content.
      onClick={(event) => {
        if (event.target === dialog.current && !busy) dialog.current?.close();
      }}
      className="confirm-dialog fixed inset-0 m-auto h-fit w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-line bg-surface p-0 text-ink shadow-lift"
    >
      <div className="p-6 sm:p-7">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-danger-100 text-danger">
          <Icon name="logout" size={22} />
        </span>
        <h2 id={titleId} className="mt-4 font-display text-xl font-bold text-ink">
          {t('web.signOut.title')}
        </h2>
        <p id={bodyId} className="mt-2 text-sm leading-relaxed text-muted">
          {t('web.signOut.body')}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={() => dialog.current?.close()}
            className="rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-brand-500 hover:text-brand-600 disabled:opacity-60"
          >
            {t('web.signOut.cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={confirm}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-danger-fill px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
          >
            {busy && <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}
            {t('web.signOut.confirm')}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** A button that opens the sign-out confirmation. */
export function SignOutButton({
  onSignOut,
  className,
  children,
  label,
}: {
  onSignOut: () => Promise<void> | void;
  className: string;
  children: ReactNode;
  /** Accessible name when the button shows only an icon. */
  label?: string;
}) {
  const dialog = useRef<SignOutHandle>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={trigger} type="button" aria-haspopup="dialog" aria-label={label} onClick={() => dialog.current?.open(trigger.current)} className={className}>
        {children}
      </button>
      <SignOutDialog ref={dialog} onSignOut={onSignOut} />
    </>
  );
}
