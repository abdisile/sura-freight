'use client';

import { setApiClient } from '@freight/shared/api';
import { useSyncExternalStore } from 'react';

import { createClient } from './supabase/client';

// The shared data functions (packages/shared/src/api) run with the signed-in browser client.
setApiClient(createClient);

/**
 * Who is signed in on the customer/driver website. For usability only (which page to show):
 * the database decides what each person may read or change (RLS), whatever the page does.
 */
export type UserState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'ready'; userId: string; role: 'customer' | 'driver' | 'admin'; name: string; email: string };

const LOADING: UserState = { status: 'loading' };
let current: UserState = LOADING;
let generation = 0;
let listening = false;
let checkedAt = 0;
const listeners = new Set<() => void>();
/** How often a page appearing may trigger a quiet re-check. */
const QUIET_RECHECK_MS = 60_000;

function publish(next: UserState) {
  current = next;
  for (const listener of listeners) listener();
}

const same = (a: UserState, b: UserState) =>
  a.status === b.status &&
  (a.status !== 'ready' || (b.status === 'ready' && a.userId === b.userId && a.role === b.role && a.name === b.name && a.email === b.email));

async function evaluate(): Promise<UserState> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { status: 'signedOut' };
  const { data: user, error: userError } = await supabase.auth.getUser();
  if (!user.user) {
    // 401/403: the server rejected the session. Anything else (network, timeout) is temporary and
    // must not sign the person out of the page: keep the last answer.
    if (userError && userError.status !== 401 && userError.status !== 403) throw userError;
    return { status: 'signedOut' };
  }
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: profile, error } = await supabase.from('profiles').select('role, full_name').eq('id', user.user.id).maybeSingle();
    if (!error && profile) {
      return { status: 'ready', userId: user.user.id, role: profile.role, name: profile.full_name ?? '', email: user.user.email ?? '' };
    }
    lastError = error;
    // A brand-new account's profile is created by a trigger: give it a moment.
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
  }
  if (lastError) throw lastError;
  return { status: 'signedOut' };
}

function refresh(reset: boolean): Promise<void> {
  const mine = ++generation;
  checkedAt = Date.now();
  if (reset && current.status !== 'loading') publish(LOADING);
  return evaluate()
    .then((next) => {
      if (mine === generation && !same(current, next)) publish(next);
    })
    .catch(() => {});
}

/**
 * Recompute now and show the loading view meanwhile: after signing in or out, so the next page
 * never acts on the old answer.
 */
export function recheckUserSession() {
  void refresh(true);
}

/**
 * Re-check quietly in the background (after a profile change, a page appearing, the tab regaining
 * focus): the current page stays as it is and only a different answer is published. Earlier, these
 * re-checks flipped the whole dashboard to the loading view, which looked like a full page reload.
 */
let quietPending = false;
export function revalidateUserSession() {
  if (quietPending) return;
  quietPending = true;
  setTimeout(() => {
    void refresh(false).finally(() => {
      quietPending = false;
    });
  }, 0);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!listening) {
    listening = true;
    // INITIAL_SESSION and TOKEN_REFRESHED never change who is signed in or their role.
    createClient().auth.onAuthStateChange((event) => {
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
      revalidateUserSession();
    });
    // A first check that failed offline is retried when the connection returns.
    window.addEventListener('online', () => {
      if (current.status === 'loading') revalidateUserSession();
    });
  }
  if (current.status === 'loading' || Date.now() - checkedAt > QUIET_RECHECK_MS) revalidateUserSession();
  return () => {
    listeners.delete(listener);
  };
}

export function useUserSession(): UserState {
  return useSyncExternalStore(subscribe, () => current, () => LOADING);
}

/** Home page of each role, relative to /[lang]. */
export const homeFor = (role: 'customer' | 'driver' | 'admin') => (role === 'admin' ? '/admin' : `/${role}`);
