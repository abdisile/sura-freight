import { useEffect, useState, useSyncExternalStore } from 'react';

// One shared one-second ticker for every live countdown on screen: it runs only while something is
// listening, and only the components that read it re-render (not whole lists).
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let current = Date.now();

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    current = Date.now();
    timer = setInterval(() => {
      current = Date.now();
      listeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** The current time, updated every second (shared timer). */
export function useSecondClock(): number {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

/** The current time, updated every minute (for filtering lists, not for display). */
export function useMinuteClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}
