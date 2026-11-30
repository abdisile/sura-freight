'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A native modal <dialog> for menus and drawers (phone navigation). showModal() makes the rest of
 * the page inert; Escape closes it (the browser's cancel event); Tab and Shift+Tab wrap inside it; a
 * click on the dimmed backdrop closes it; focus returns to the button that opened it. Next.js keeps
 * visited pages alive in the background (Activity), so the dialog also closes when its page is hidden.
 */
export function useModalDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  const show = useCallback(() => {
    const d = dialog.current;
    if (!d || d.open) return;
    d.showModal();
    setOpen(true);
  }, []);
  const close = useCallback(() => dialog.current?.close(), []);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    const onClose = () => {
      setOpen(false);
      trigger.current?.focus();
    };
    d.addEventListener('close', onClose);
    return () => d.removeEventListener('close', onClose);
  }, []);

  useLayoutEffect(() => {
    const d = dialog.current;
    return () => d?.close();
  }, []);

  const onKeyDown = useCallback((event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== 'Tab' || !dialog.current) return;
    const focusable = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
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
  }, []);

  // A click on the backdrop lands on the <dialog> element itself, not on its content.
  const onClick = useCallback((event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialog.current) dialog.current?.close();
  }, []);

  return { dialog, trigger, open, show, close, onKeyDown, onClick };
}
