'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';

import { createClient } from './supabase/client';

/**
 * Where an admin is in the sign-in process. The admin pages use this to decide what to show.
 * This is for usability only: the database refuses admin data and actions unless the session is
 * an admin with a verified authenticator code (aal2), whatever the page shows (CLAUDE.md, D-49).
 */
export type AdminState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'notAdmin' }
  | { status: 'needsSetup' }
  | { status: 'needsVerify' }
  | { status: 'ready'; name: string; email: string };

/** A lookup that failed for a reason other than "not signed in" (e.g. a dropped connection). */
class TransientError extends Error {}

async function evaluateOnce(supabase: SupabaseClient): Promise<AdminState> {
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) return { status: 'signedOut' };

  // Confirms the session with the server (getSession alone only reads local storage).
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (!userData.user) {
    // 401/403: the server rejected the session (expired, signed out elsewhere). Anything else
    // (network, timeout, 5xx) is temporary and must not log the person out.
    if (userError && userError.status !== 401 && userError.status !== 403) throw new TransientError(userError.message);
    return { status: 'signedOut' };
  }
  const user = userData.user;

  // Everyone can read their own profile row, even before the second step.
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) throw new TransientError(profileError.message);
  if (profile?.role !== 'admin') return { status: 'notAdmin' };

  const { data: aal, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aalError) throw new TransientError(aalError.message);
  if (aal?.currentLevel === 'aal2') return { status: 'ready', name: profile.full_name ?? '', email: user.email ?? '' };

  // `totp` lists verified authenticator apps only.
  const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
  if (factorsError) throw new TransientError(factorsError.message);
  return factors?.totp?.length ? { status: 'needsVerify' } : { status: 'needsSetup' };
}

/** Like evaluateOnce, retrying temporary failures a few times before giving up. */
export async function evaluateAdmin(supabase: SupabaseClient): Promise<AdminState> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await evaluateOnce(supabase);
    } catch (error) {
      if (!(error instanceof TransientError) || attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
}

/*
 * One shared admin state for all admin pages, instead of one per page. Next.js keeps recently
 * visited pages alive in the background with their old state; a per-page state could therefore
 * reappear stale (e.g. "signed out" from before sign-in) and redirect the wrong way. Here, every
 * recomputation first resets the state to `loading`, so pages only ever act on a fresh answer.
 */
const LOADING: AdminState = { status: 'loading' };
let current: AdminState = LOADING;
let generation = 0;
let listening = false;
const listeners = new Set<() => void>();

function publish(next: AdminState) {
  current = next;
  for (const listener of listeners) listener();
}

/**
 * Marks the admin state as `loading` right away and recomputes it. Call this after any sign-in
 * step (password, code, sign-out) and before navigating, so the next page never sees the old answer.
 */
export function recheckAdminSession() {
  refresh();
}

function refresh() {
  const mine = ++generation;
  if (current.status !== 'loading') publish(LOADING);
  evaluateAdmin(createClient())
    .then((next) => {
      if (mine === generation) publish(next);
    })
    // Still failing after retries (e.g. offline): stay on the loading view, never sign out.
    .catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!listening) {
    listening = true;
    // Supabase advises against awaiting other calls inside this callback.
    createClient().auth.onAuthStateChange(() => setTimeout(refresh, 0));
  }
  // Each page (re)appearing gets a fresh answer.
  setTimeout(refresh, 0);
  return () => {
    listeners.delete(listener);
  };
}

export function useAdminSession(): AdminState {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => LOADING,
  );
}

/** The page each state belongs on, relative to /[lang]. */
export function adminPathFor(state: AdminState): string | null {
  switch (state.status) {
    case 'signedOut':
    case 'notAdmin':
      return '/staff/sign-in';
    case 'needsSetup':
      return '/admin/setup-mfa';
    case 'needsVerify':
      return '/admin/verify';
    case 'ready':
      return '/admin';
    default:
      return null;
  }
}
