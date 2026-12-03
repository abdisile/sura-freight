// Fake users for API tests. Every test signs in through the public API with the anon key,
// exactly like the website and the apps do, so RLS is what decides the result.
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as OTPAuth from 'otpauth';
import { SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL } from './env';

export type Role = 'customer' | 'driver' | 'admin';
export type StaffPermission =
  | 'review_shipments'
  | 'manage_jobs'
  | 'verify_documents'
  | 'verify_payments'
  | 'record_payouts'
  | 'manage_staff'
  | 'manage_settings';

export type TestUser = {
  id: string;
  role: Role;
  email: string;
  phone: string | null;
  password: string;
  /** Signed-in client for this user (aal1). */
  client: SupabaseClient;
};

const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

/** Service-role client. Test setup/cleanup only; never used to make assertions about access. */
export const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, noSession);

/** A client with no session: what an anonymous visitor (or attacker) gets. */
export function anonClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, noSession);
}

const created: string[] = [];

function fakePhone() {
  // +2519 followed by 8 random digits: valid E.164 format, clearly fake test data.
  return `+2519${String(randomInt(0, 100_000_000)).padStart(8, '0')}`;
}

/**
 * Creates a fake confirmed user through the Auth admin API (no email is sent) and signs them in.
 * Admins are created the same way scripts/create-admin.mjs does it.
 */
export async function createTestUser(
  role: Role,
  options: { permissions?: StaffPermission[]; fullName?: string } = {},
): Promise<TestUser> {
  const email = `test-${role}-${randomUUID().slice(0, 8)}@example.test`;
  const password = randomBytes(18).toString('base64url');
  const phone = role === 'admin' ? null : fakePhone();

  // Admins need the one-time claim code, exactly like scripts/create-admin.mjs (S-14).
  const claim = role === 'admin' ? randomBytes(24).toString('hex') : undefined;
  if (role === 'admin') {
    const { error: pendingError } = await serviceClient.from('pending_admins').upsert({ email, claim });
    if (pendingError) throw new Error(`pending admin failed: ${pendingError.message}`);
  }
  const { data, error } = await serviceClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      role: role === 'admin' ? undefined : role,
      phone: phone ?? undefined,
      full_name: options.fullName ?? `Fake ${role}`,
      admin_claim: claim,
    },
    // Admins are created exactly like scripts/create-admin.mjs does it: a server-only marker.
    app_metadata: role === 'admin' ? { freight_role: 'admin' } : undefined,
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  const id = data.user.id;
  created.push(id);

  if (role === 'admin' && options.permissions?.length) {
    const rows = options.permissions.map((permission) => ({ user_id: id, permission }));
    const { error: permError } = await serviceClient.from('staff_permissions').insert(rows);
    if (permError) throw new Error(`grant permissions failed: ${permError.message}`);
  }

  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, noSession);
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`sign-in failed: ${signInError.message}`);

  return { id, role, email, phone, password, client };
}

/**
 * Enrols an authenticator-app (TOTP) factor for the user and verifies it, upgrading the
 * session to MFA level aal2, which admin actions require (D-49).
 */
export async function upgradeToMfa(user: TestUser): Promise<void> {
  const { data: enrolled, error } = await user.client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'test' });
  if (error || !enrolled) throw new Error(`MFA enrol failed: ${error?.message}`);
  const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(enrolled.totp.secret), digits: 6, period: 30 });
  const { error: verifyError } = await user.client.auth.mfa.challengeAndVerify({
    factorId: enrolled.id,
    code: totp.generate(),
  });
  if (verifyError) throw new Error(`MFA verify failed: ${verifyError.message}`);
}

/**
 * Deletes every user created in this test run (profiles cascade). One at a time: related accounts
 * (e.g. a staff member and the driver they reviewed) share rows, and parallel deletes can deadlock.
 */
export async function deleteTestUsers(): Promise<void> {
  const ids = created.splice(0);
  const results = [];
  for (const id of ids) results.push(await serviceClient.auth.admin.deleteUser(id));
  const failed = results.filter((r) => r.error).map((r) => r.error?.message);
  if (failed.length) throw new Error(`Could not delete ${failed.length} test user(s): ${failed.join('; ')}`);
}
