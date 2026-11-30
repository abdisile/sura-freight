'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Icon } from './icons';

export type MenuItem = {
  key: string;
  label: ReactNode;
  /** Small text on the right (e.g. the language code). */
  hint?: ReactNode;
  checked: boolean;
  /** A link (language pages) or an action (theme). */
  href?: string;
  onSelect?: () => void;
  lang?: string;
};

/**
 * A compact header button that opens a small menu of choices (language, theme). Keyboard:
 * Enter/Space/ArrowDown open it, arrows/Home/End move, Escape closes and returns focus to the
 * button, Tab leaves; a click outside closes it.
 */
export function MenuButton({
  label,
  button,
  items,
  tone = 'default',
  compact = false,
}: {
  /** Accessible name of the button and the menu. */
  label: string;
  /** What the button shows (icon, current value). */
  button: ReactNode;
  items: MenuItem[];
  tone?: 'default' | 'onBlue' | 'ghost';
  /** A round icon-only button (no chevron), for tight phone headers. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const refs = useRef<(HTMLElement | null)[]>([]);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    refs.current[Math.max(0, items.findIndex((i) => i.checked))]?.focus();
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, items]);

  function close(focusTrigger: boolean) {
    setOpen(false);
    if (focusTrigger) trigger.current?.focus();
  }

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const at = refs.current.findIndex((el) => el === document.activeElement);
    const move = (to: number) => {
      e.preventDefault();
      refs.current[(to + items.length) % items.length]?.focus();
    };
    if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (e.key === 'ArrowDown') move(at + 1);
    else if (e.key === 'ArrowUp') move(at - 1);
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(items.length - 1);
    else if (e.key === 'Tab') setOpen(false);
  }

  const itemClass = (checked: boolean) =>
    `flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm outline-none transition focus-visible:bg-brand-50 ${
      checked ? 'font-semibold text-brand-600' : 'text-ink-2 hover:bg-brand-50'
    }`;

  return (
    <div ref={root} className="relative" onKeyDown={open ? onMenuKey : undefined}>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`flex h-10 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition active:scale-95 ${compact ? 'w-10' : 'px-3'} ${
          tone === 'onBlue'
            ? 'bg-white/15 text-white hover:bg-white/25'
            : tone === 'ghost'
              ? 'text-ink-2 hover:bg-ink/7 hover:text-ink'
              : 'border border-line bg-surface text-ink-2 hover:border-brand-500 hover:text-brand-600'
        }`}
      >
        {button}
        {!compact && <Icon name="chevronDown" size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />}
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label={label} className="pop-menu absolute right-0 z-50 mt-2 grid min-w-44 gap-0.5 rounded-2xl border border-line bg-surface p-1.5 shadow-lift">
          {items.map((item, i) => {
            const content = (
              <>
                <span>{item.label}</span>
                {item.hint !== undefined && <span className="text-xs font-semibold uppercase text-muted">{item.hint}</span>}
              </>
            );
            const ref = (el: HTMLElement | null) => {
              refs.current[i] = el;
            };
            return item.href ? (
              <Link
                key={item.key}
                ref={ref}
                role="menuitemradio"
                aria-checked={item.checked}
                href={item.href}
                lang={item.lang}
                onClick={() => setOpen(false)}
                className={itemClass(item.checked)}
              >
                {content}
              </Link>
            ) : (
              <button
                key={item.key}
                ref={ref}
                type="button"
                role="menuitemradio"
                aria-checked={item.checked}
                onClick={() => {
                  item.onSelect?.();
                  close(true);
                }}
                className={itemClass(item.checked)}
              >
                {content}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
