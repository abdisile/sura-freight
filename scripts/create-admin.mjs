// Creates an administration (staff) account. Run by the operator on a trusted machine; it uses the
// service role key from the root .env, so it must never ship with the website or apps (CLAUDE.md).
//
// Usage:
//   node scripts/create-admin.mjs --email staff@example.com --name "Staff Name" [--permissions all|p1,p2]
//
// Permissions (DECISIONS D-27): review_shipments, manage_jobs, verify_documents, verify_payments,
// record_payouts, manage_staff, manage_settings. Default: all (for the first admin).
//
// Prints a one-time temporary password. At first sign-in on the website the admin must set up an
// authenticator app (MFA, D-49) before any admin page opens. Ask them to change the password then.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const PERMISSIONS = [
  'review_shipments',
  'manage_jobs',
  'verify_documents',
  'verify_payments',
  'record_payouts',
  'manage_staff',
  'manage_settings',
];

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
function loadEnvFile() {
  const path = join(root, '.env');
  if (!existsSync(path)) return {};
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('='))
      .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
  );
}

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function fail(message) {
  console.error(`create-admin: ${message}`);
  process.exit(1);
}

const env = { ...loadEnvFile(), ...process.env };
const url = env.SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) fail('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (root .env).');

const email = arg('email')?.trim().toLowerCase();
const name = arg('name')?.trim();
const permissionArg = arg('permissions') ?? 'all';
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('--email is required and must be an email address.');
if (!name || name.length < 2) fail('--name is required.');
const permissions = permissionArg === 'all' ? PERMISSIONS : permissionArg.split(',').map((p) => p.trim()).filter(Boolean);
const unknown = permissions.filter((p) => !PERMISSIONS.includes(p));
if (unknown.length) fail(`unknown permission(s): ${unknown.join(', ')}. Allowed: ${PERMISSIONS.join(', ')}`);

const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const password = randomBytes(18).toString('base64url');

// Mark the email as an admin-to-be (service role only) with a one-time code; the sign-up trigger
// consumes it only when the new user carries the same code, so a stranger signing up with this
// email at the same moment stays a normal account (M8.1, S-14).
const claim = randomBytes(24).toString('hex');
const { error: pendingError } = await supabase.from('pending_admins').upsert({ email, claim, created_at: new Date().toISOString() });
if (pendingError) fail(`could not prepare the admin account: ${pendingError.message}`);

const { data, error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: name, admin_claim: claim },
  app_metadata: { freight_role: 'admin' },
});
if (error || !data.user) {
  await supabase.from('pending_admins').delete().eq('email', email);
  fail(`could not create the account: ${error?.message ?? 'unknown error'}`);
}

const id = data.user.id;
// The code is used up; remove it from the account's metadata.
await supabase.auth.admin.updateUserById(id, { user_metadata: { full_name: name, admin_claim: null } });
const { data: profile } = await supabase.from('profiles').select('role').eq('id', id).single();
if (profile?.role !== 'admin') {
  await supabase.auth.admin.deleteUser(id);
  fail('the account was not created as an admin (is migration 20261114062800 applied?). Nothing was kept.');
}

const { error: permError } = await supabase
  .from('staff_permissions')
  .insert(permissions.map((permission) => ({ user_id: id, permission })));
if (permError) {
  await supabase.auth.admin.deleteUser(id);
  fail(`could not grant permissions: ${permError.message}. Nothing was kept.`);
}

console.log('');
console.log(`Admin account created for ${email}`);
console.log(`Permissions: ${permissions.join(', ')}`);
console.log('');
console.log(`Temporary password (shown once): ${password}`);
console.log('');
console.log('Next: sign in on the website (/en/admin), set up an authenticator app when asked, and change the password.');
