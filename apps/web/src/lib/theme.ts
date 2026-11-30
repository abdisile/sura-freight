'use client';

import { useSyncExternalStore } from 'react';

import { THEME_KEY } from './theme-script';

/**
 * Light / Dark / System, chosen per device (localStorage). Light is the default. The inline script
 * in the root layout (theme-script.ts) applies the choice before the first paint; this module keeps
 * it in step afterwards (menu, account page, other tabs, the system setting when "System" is chosen).
 */
export type ThemeMode = 'light' | 'dark' | 'system';
export const THEME_MODES: ThemeMode[] = ['light', 'dark', 'system'];

function stored(): ThemeMode {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'dark' || value === 'system' ? value : 'light';
  } catch {
    return 'light';
  }
}

const systemQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

function apply(mode: ThemeMode) {
  const dark = mode === 'dark' || (mode === 'system' && systemQuery().matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.style.colorScheme = dark ? 'dark' : 'light';
}

let mode: ThemeMode | null = null;
let watching = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!watching) {
    watching = true;
    systemQuery().addEventListener('change', () => {
      if ((mode ?? stored()) === 'system') apply('system');
      notify();
    });
    window.addEventListener('storage', (event) => {
      if (event.key !== THEME_KEY) return;
      mode = stored();
      apply(mode);
      notify();
    });
  }
  return () => {
    listeners.delete(listener);
  };
}

export function setThemeMode(next: ThemeMode) {
  mode = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // Private mode or storage blocked: the choice still applies to this page.
  }
  apply(next);
  notify();
}

/** The chosen mode ('light' while rendering on the server). */
export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribe, () => (mode ??= stored()), () => 'light');
}

/** What the page shows right now, for the sun or moon icon. */
export function useResolvedTheme(): 'light' | 'dark' {
  return useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
    () => 'light',
  );
}
