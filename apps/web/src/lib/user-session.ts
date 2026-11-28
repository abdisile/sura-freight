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
const listeners = new Set<() => void>();

function publish(next: UserState) {
  current = next;
  for (const listener of listeners) listener();
}

async function evaluate(): Promise<UserState> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) return { status: 'signedOut' };
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return { status: 'signedOut' };
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: profile, error } = await supabase.from('profiles').select('role, full_name').eq('id', user.user.id).maybeSingle();
    if (!error && profile) {
      return { status: 'ready', userId: user.user.id, role: profile.role, name: profile.full_name ?? '', email: user.user.email ?? '' };
    }
    // A brand-new account's profile is created by a trigger: give it a moment.
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
  }
  return { status: 'signedOut' };
}

/** Recompute now (after sign-in / sign-out), so the next page never acts on an old answer. */
export function recheckUserSession() {
  const mine = ++generation;
  if (current.status !== 'loading') publish(LOADING);
  evaluate()
    .then((next) => {
      if (mine === generation) publish(next);
    })
    .catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!listening) {
    listening = true;
    createClient().auth.onAuthStateChange(() => setTimeout(recheckUserSession, 0));
  }
  if (current.status === 'loading') setTimeout(recheckUserSession, 0);
  return () => {
    listeners.delete(listener);
  };
}

export function useUserSession(): UserState {
  return useSyncExternalStore(subscribe, () => current, () => LOADING);
}

/** Home page of each role, relative to /[lang]. */
export const homeFor = (role: 'customer' | 'driver' | 'admin') => (role === 'admin' ? '/admin' : `/${role}`);
