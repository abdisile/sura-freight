import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Each app registers how to get its signed-in Supabase client once at start-up (the app's secure
 * session storage, the website's cookie-based browser client). Only the public URL and anon key are
 * ever used: no secrets in this package.
 */
let provider: (() => SupabaseClient) | null = null;

export function setApiClient(getClient: () => SupabaseClient): void {
  provider = getClient;
}

export function db(): SupabaseClient {
  if (!provider) throw new Error('Supabase client not registered: call setApiClient() at start-up.');
  return provider();
}
