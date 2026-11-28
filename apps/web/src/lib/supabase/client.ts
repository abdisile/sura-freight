'use client';

import { retryingFetch } from '@freight/shared';
import { createBrowserClient } from '@supabase/ssr';
import { assertSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from './env';

const fetchWithRetry = retryingFetch();

/**
 * Supabase client for Client Components. Uses the signed-in user's session; RLS decides what it can see.
 * Reads are tried again if the connection drops (M7.6).
 */
export function createClient() {
  assertSupabaseConfigured();
  return createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { fetch: fetchWithRetry } });
}
