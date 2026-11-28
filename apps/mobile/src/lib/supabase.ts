import { retryingFetch } from '@freight/shared';
import { setApiClient } from '@freight/shared/api';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { authStorage } from './secure-storage';

// The app only ever receives the public URL and anon (publishable) key (CLAUDE.md).
// Never put the service role / secret key here.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const supabaseConfigured = Boolean(url && anonKey);

let client: SupabaseClient | null = null;

/** Lazily created so the app still opens (with a clear message) before .env is filled in. */
export function getSupabase(): SupabaseClient {
  if (!supabaseConfigured) {
    throw new Error('Supabase is not configured: fill in the root .env and run `npm run env:sync`.');
  }
  if (!client) {
    client = createClient(url, anonKey, {
      // Reads are tried again if the connection drops (M7.6).
      global: { fetch: retryingFetch() },
      auth: {
        storage: authStorage,
        autoRefreshToken: true,
        persistSession: true,
        // Links from emails (confirmation, password reset) are handled by the reset-password screen.
        detectSessionInUrl: false,
      },
    });
    // Refresh tokens only while the app is in the foreground (Supabase React Native guidance).
    if (Platform.OS !== 'web') {
      AppState.addEventListener('change', (state) => {
        if (state === 'active') client?.auth.startAutoRefresh();
        else client?.auth.stopAutoRefresh();
      });
    }
  }
  return client;
}

// The shared data functions (packages/shared/src/api) use this app's signed-in client.
setApiClient(getSupabase);
