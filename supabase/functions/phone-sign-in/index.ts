// Phone + password sign-in (DECISIONS D-05, MILESTONES 3.1a).
//
// Supabase Auth's own phone sign-in needs an SMS provider, which is off on purpose (an SMS
// provider would send phone numbers abroad, D-50). People sign up with email + phone + password,
// so this function finds the account for a phone number and signs in with the password through
// Supabase Auth, returning the normal session.
//
// Security:
// - Unknown phone and wrong password give the same answer (and both run a password check),
//   so the function cannot be used to find out who is registered.
// - The account's email is never returned.
// - Failed attempts are limited per phone number and per network address (app_settings).
// - Admin accounts cannot sign in here; they use the website with MFA.
//
// Request:  POST { "phone": "+251911234567", "password": "..." }
// Response: 200 { access_token, refresh_token, expires_in, expires_at, token_type }
//           400 { code: "invalid_credentials" | "validation_failed" }
//           429 { code: "over_request_rate_limit" }
import { createClient } from 'npm:@supabase/supabase-js@2';

const E164_ET_MOBILE = /^\+251[79]\d{8}$/;
// A real-looking address that can never have an account, used to spend the same time on a
// password check when the phone number is unknown.
const NO_ACCOUNT_EMAIL = 'no-account@invalid.invalid';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

const url = Deno.env.get('SUPABASE_URL') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, serviceKey, noSession);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json(405, { code: 'method_not_allowed' });

  let phone = '';
  let password = '';
  try {
    const body = await req.json();
    phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
    password = typeof body?.password === 'string' ? body.password : '';
  } catch {
    return json(400, { code: 'validation_failed' });
  }
  if (!E164_ET_MOBILE.test(phone) || password.length === 0 || password.length > 72) {
    return json(400, { code: 'validation_failed' });
  }

  // The first address in X-Forwarded-For is the caller, as seen by the platform's gateway.
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;

  const { data: email, error: lookupError } = await admin.rpc('phone_sign_in_lookup', { p_phone: phone, p_ip: ip });
  if (lookupError) {
    if (lookupError.hint === 'rate_limited') return json(429, { code: 'over_request_rate_limit' });
    console.error('phone_sign_in_lookup failed', lookupError.message);
    return json(500, { code: 'unexpected_failure' });
  }

  // Sign in through Supabase Auth, passing the caller's address along so Auth's own per-address
  // limits apply to the person, not to this function.
  const auth = createClient(url, anonKey, {
    ...noSession,
    global: { headers: ip ? { 'X-Forwarded-For': ip } : {} },
  });
  const { data, error } = await auth.auth.signInWithPassword({ email: email ?? NO_ACCOUNT_EMAIL, password });

  const succeeded = !!email && !error && !!data.session;
  await admin.rpc('phone_sign_in_record', { p_phone: phone, p_ip: ip, p_succeeded: succeeded });

  if (error?.code === 'over_request_rate_limit') return json(429, { code: 'over_request_rate_limit' });
  if (error?.code === 'email_not_confirmed' && email) return json(400, { code: 'email_not_confirmed' });
  if (!succeeded) return json(400, { code: 'invalid_credentials' });

  const { access_token, refresh_token, expires_in, expires_at, token_type } = data.session!;
  return json(200, { access_token, refresh_token, expires_in, expires_at, token_type });
});
