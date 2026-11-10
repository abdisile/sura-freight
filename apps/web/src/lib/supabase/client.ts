'use client';

import { createBrowserClient } from '@supabase/ssr';
import { assertSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from './env';

/** Supabase client for Client Components. Uses the signed-in user's session; RLS decides what it can see. */
export function createClient() {
  assertSupabaseConfigured();
  return createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}
