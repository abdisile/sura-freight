// Removes a staff member's authenticator app (lost or replaced phone), so they can set up a new one at
// their next sign-in (docs/RUNBOOK.md). Run by the operator on a trusted machine: it uses the service
// role key from the root .env and must never ship with the website or apps (CLAUDE.md).
//
// Usage:
//   node scripts/reset-staff-mfa.mjs --email staff@example.com --reason "lost phone, confirmed by phone call"
//
// Confirm the person's identity outside email first (in person or a call to a known number): whoever
// resets the authenticator can sign in with only the password. Every reset is written to the audit log.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fail = (message) => {
  console.error(`ERROR: ${message}`);
  process.exit(1);
};
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const fileEnv = existsSync(join(root, '.env'))
  ? Object.fromEntries(
      readFileSync(join(root, '.env'), 'utf8')
        .split(/\r?\n/)
        .filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('='))
        .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
    )
  : {};
const env = { ...fileEnv, ...process.env };
if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) fail('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (root .env).');

const email = arg('email')?.trim().toLowerCase();
const reason = arg('reason')?.trim();
if (!email) fail('--email is required.');
if (!reason || reason.length < 10) fail('--reason is required: say how the person was confirmed (at least 10 characters).');

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

// Find the account (staff only).
let user = null;
for (let page = 1; !user; page++) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
  if (error) fail(`could not list accounts: ${error.message}`);
  user = data.users.find((u) => u.email?.toLowerCase() === email) ?? null;
  if (data.users.length < 200) break;
}
if (!user) fail(`no account with the email ${email}.`);
const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
if (profile?.role !== 'admin') fail('this account is not a staff account; customers and drivers do not use authenticator apps.');

const { data: factors, error: listError } = await supabase.auth.admin.mfa.listFactors({ userId: user.id });
if (listError) fail(`could not read the authenticator apps: ${listError.message}`);
if (!factors.factors.length) {
  console.log('This staff member has no authenticator app set up. Nothing to do.');
  process.exit(0);
}
for (const factor of factors.factors) {
  const { error } = await supabase.auth.admin.mfa.deleteFactor({ userId: user.id, id: factor.id });
  if (error) fail(`could not remove an authenticator app: ${error.message}`);
}
const { error: auditError } = await supabase.from('audit_log').insert({
  actor_id: null,
  actor_role: null,
  action: 'staff.mfa_reset',
  entity: 'profiles',
  entity_id: user.id,
  reason,
  details: { factors_removed: factors.factors.length, by: 'scripts/reset-staff-mfa.mjs' },
});
if (auditError) console.error(`WARNING: the reset worked but the audit row failed: ${auditError.message}`);

console.log(`Removed ${factors.factors.length} authenticator app(s) for ${email}.`);
console.log('At their next sign-in on the website they must set up a new one before any admin page opens.');
