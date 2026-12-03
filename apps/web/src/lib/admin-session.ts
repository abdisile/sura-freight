'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';

import { createClient } from './supabase/client';

/**
 * Where an admin is in the sign-in process. The admin pages use this to decide what to show.
 * This is for usability only: the database refuses admin data and actions unless the session is
 * an admin with a verified authenticator code (aal2) — or the code is switched off with
 * admin.require_mfa = false — whatever the page shows (CLAUDE.md, D-49).
 */
export type AdminState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'notAdmin' }
  | { status: 'needsSetup' }
  | { status: 'needsVerify' }
  | { status: 'ready'; userId: string; name: string; email: string };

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
  if (aal?.currentLevel === 'aal2') return { status: 'ready', userId: user.id, name: profile.full_name ?? '', email: user.email ?? '' };

  // The authenticator step can be switched off (admin.require_mfa = false, D-49), e.g. so testers can
  // use the dev project as staff. The database then accepts admins without it; it fails closed.
  const { data: mfaRequired, error: mfaError } = await supabase.rpc('admin_mfa_required');
  if (mfaError) throw new TransientError(mfaError.message);
  if (mfaRequired === false) return { status: 'ready', userId: user.id, name: profile.full_name ?? '', email: user.email ?? '' };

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
 * One shared admin state for every staff page and the console frame, instead of one per page.
 *
 * Only the sign-in steps (password, code, sign-out) reset it to `loading` (recheckAdminSession), so
 * the next page never acts on the answer from before. Everything else re-checks quietly in the
 * background and only publishes a different answer: a page appearing (Next.js keeps recently
 * visited pages alive and re-attaches them), the tab regaining focus (Supabase then reports
 * SIGNED_IN again) or a refreshed token. Earlier, each of those flipped the whole console back to
 * the loading screen, which looked like a full page reload on every menu click.
 */
const LOADING: AdminState = { status: 'loading' };
let current: AdminState = LOADING;
let generation = 0;
let listening = false;
let checkedAt = 0;
const listeners = new Set<() => void>();
/** How often a page appearing may trigger a quiet re-check. */
const QUIET_RECHECK_MS = 60_000;

function publish(next: AdminState) {
  current = next;
  for (const listener of listeners) listener();
}

const same = (a: AdminState, b: AdminState) =>
  a.status === b.status && (a.status !== 'ready' || (b.status === 'ready' && a.userId === b.userId && a.name === b.name && a.email === b.email));

/**
 * Marks the admin state as `loading` right away and recomputes it. Call this after any sign-in
 * step (password, code, sign-out) and before navigating, so the next page never sees the old answer.
 */
export function recheckAdminSession() {
  void refresh(true);
}

function refresh(reset: boolean): Promise<void> {
  const mine = ++generation;
  checkedAt = Date.now();
  if (reset && current.status !== 'loading') publish(LOADING);
  return (
    evaluateAdmin(createClient())
      .then((next) => {
        if (mine === generation && !same(current, next)) publish(next);
      })
      // Still failing after retries (e.g. offline): keep the last answer (or the loading view), never sign out.
      .catch(() => {})
  );
}

/** One quiet re-check at a time, whoever asks (the frame and the page often appear together). */
let quietPending = false;
function quietRefresh() {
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
    // Supabase advises against awaiting other calls inside this callback. INITIAL_SESSION and
    // TOKEN_REFRESHED never change who is signed in or their role.
    createClient().auth.onAuthStateChange((event) => {
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
      quietRefresh();
    });
    // A first check that failed offline is retried when the connection returns.
    window.addEventListener('online', () => {
      if (current.status === 'loading') quietRefresh();
    });
  }
  if (current.status === 'loading' || Date.now() - checkedAt > QUIET_RECHECK_MS) quietRefresh();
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
