import { FunctionsHttpError } from '@supabase/supabase-js';

import { getSupabase } from './supabase';

/**
 * Phone + password sign-in through the `phone-sign-in` Edge Function (D-05). On success the
 * returned session is stored like any other sign-in, so the auth listener opens the right area.
 * Returns an i18n error key, or null on success.
 */
export async function signInWithPhone(phone: string, password: string): Promise<string | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase.functions.invoke<{ access_token: string; refresh_token: string }>('phone-sign-in', {
    body: { phone, password },
  });

  if (error) {
    let code = '';
    if (error instanceof FunctionsHttpError) {
      code = ((await error.context.json().catch(() => ({}))) as { code?: string }).code ?? '';
    }
    switch (code) {
      case 'invalid_credentials':
      case 'validation_failed':
        return 'errors.invalidPhoneCredentials';
      case 'over_request_rate_limit':
        return 'errors.tooManyAttempts';
      case 'email_not_confirmed':
        return 'errors.emailNotConfirmed';
      default:
        return code ? 'errors.unknown' : 'errors.network';
    }
  }
  if (!data?.access_token || !data.refresh_token) return 'errors.unknown';

  const { error: sessionError } = await supabase.auth.setSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
  });
  return sessionError ? 'errors.unknown' : null;
}
