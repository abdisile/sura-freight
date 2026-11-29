'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@freight/shared';

import { Icon } from './icons';

/**
 * One compact language selector for every header: a globe button with the current code (EN/OM/AM)
 * that opens a small menu of the three languages. Keyboard: Enter/Space/ArrowDown open it, arrows
 * move, Escape closes and returns focus; a click outside closes it. `path` is the route after the
 * language segment. `inline` (footer only) lists the three names as plain links.
 */
export function LanguageSwitcher({
  current,
  path = '',
  label,
  tone = 'default',
  variant = 'menu',
}: {
  current: Language;
  path?: string;
  label: string;
  tone?: 'default' | 'onBlue';
  variant?: 'menu' | 'inline';
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLAnchorElement | null)[]>([]);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    // Focus the current language when the menu opens.
    items.current[Math.max(0, LANGUAGES.indexOf(current))]?.focus();
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, current]);

  if (variant === 'inline') {
    return (
      <nav aria-label={label} className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
        {LANGUAGES.map((code) => (
          <Link
            key={code}
            href={`/${code}${path}`}
            lang={code}
            aria-current={code === current ? 'page' : undefined}
            className={code === current ? 'font-semibold text-ink underline decoration-brand-500 decoration-2 underline-offset-4' : 'text-muted hover:text-ink'}
          >
            {LANGUAGE_NAMES[code]}
          </Link>
        ))}
      </nav>
    );
  }

  function close(focusButton: boolean) {
    setOpen(false);
    if (focusButton) button.current?.focus();
  }

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const at = items.current.findIndex((el) => el === document.activeElement);
    const move = (to: number) => {
      e.preventDefault();
      items.current[(to + LANGUAGES.length) % LANGUAGES.length]?.focus();
    };
    if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (e.key === 'ArrowDown') move(at + 1);
    else if (e.key === 'ArrowUp') move(at - 1);
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(LANGUAGES.length - 1);
    else if (e.key === 'Tab') setOpen(false);
  }

  return (
    <div ref={root} className="relative" onKeyDown={open ? onMenuKey : undefined}>
      <button
        ref={button}
        type="button"
        aria-label={`${label}: ${LANGUAGE_NAMES[current]}`}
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
        className={`flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition active:scale-95 ${
          tone === 'onBlue'
            ? 'bg-white/15 text-white hover:bg-white/25'
            : 'border border-line bg-surface text-ink-2 hover:border-brand-500 hover:text-brand-600'
        }`}
      >
        <Icon name="globe" size={18} />
        <span className="uppercase">{current}</span>
        <Icon name="chevronDown" size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          className="lang-menu absolute right-0 z-50 mt-2 grid min-w-44 gap-0.5 rounded-2xl border border-line bg-surface p-1.5 shadow-lift"
        >
          {LANGUAGES.map((code, i) => (
            <Link
              key={code}
              ref={(el) => {
                items.current[i] = el;
              }}
              role="menuitemradio"
              aria-checked={code === current}
              href={`/${code}${path}`}
              lang={code}
              onClick={() => setOpen(false)}
              className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm outline-none transition focus-visible:bg-brand-50 ${
                code === current ? 'font-semibold text-brand-700' : 'text-ink-2 hover:bg-brand-50'
              }`}
            >
              <span>{LANGUAGE_NAMES[code]}</span>
              <span className="text-xs font-semibold uppercase text-muted">{code}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
