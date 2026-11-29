'use client';

import { useSyncExternalStore } from 'react';

// The current time for countdowns and "stale" badges, read only in the browser and refreshed
// every minute. (Reading the clock while a page is prerendered would freeze a wrong time into it.)
let now = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, 60_000);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

function snapshot() {
  if (!now) now = Date.now();
  return now;
}

/** Milliseconds since 1970, updated each minute; 0 while rendering on the server. */
export function useNow(): number {
  return useSyncExternalStore(subscribe, snapshot, () => 0);
}

// A second clock for live countdowns (bid deadlines). One shared interval for the whole page,
// started by the first countdown that appears and stopped when the last one goes.
let nowSeconds = 0;
const secondListeners = new Set<() => void>();
let secondTimer: ReturnType<typeof setInterval> | undefined;

function subscribeSeconds(listener: () => void) {
  secondListeners.add(listener);
  if (!secondTimer) {
    nowSeconds = Date.now();
    secondTimer = setInterval(() => {
      nowSeconds = Date.now();
      secondListeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    secondListeners.delete(listener);
    if (!secondListeners.size && secondTimer) {
      clearInterval(secondTimer);
      secondTimer = undefined;
    }
  };
}

function snapshotSeconds() {
  if (!nowSeconds) nowSeconds = Date.now();
  return nowSeconds;
}

/** Milliseconds since 1970, updated every second from one shared timer; 0 on the server. */
export function useNowEverySecond(): number {
  return useSyncExternalStore(subscribeSeconds, snapshotSeconds, () => 0);
}
