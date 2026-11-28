// Restore drill (M8.5, AT8): fake data that must survive backup.sh → restore.sh on a fresh install.
//
//   node deploy/supabase/drill.mjs seed   <state.json>   (on the original install)
//   node deploy/supabase/drill.mjs verify <state.json>   (on the restored install)
//
// Reads SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY from the environment. The two
// installs have different keys; the people, passwords, authenticator secret and files must carry over.
// Fake data only (@example.test). The state file holds fake passwords: keep it in a temporary folder.
import { randomBytes, randomInt } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import * as OTPAuth from 'otpauth';

const [mode, stateFile] = process.argv.slice(2);
const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anonKey, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = process.env;
if (!['seed', 'verify'].includes(mode) || !stateFile || !url || !anonKey || !serviceKey) {
  console.error('Usage: node deploy/supabase/drill.mjs seed|verify <state.json>, with SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, serviceKey, opts);
const client = () => createClient(url, anonKey, opts);
const must = (result, what) => {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
};
const check = (ok, what) => {
  if (!ok) throw new Error(`FAILED: ${what}`);
  console.log(`  ok    ${what}`);
};
const PHOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function signIn(email, password) {
  const c = client();
  must(await c.auth.signInWithPassword({ email, password }), `sign in ${email}`);
  return c;
}

async function mfa(c, secret, factorId) {
  const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret), digits: 6, period: 30 });
  must(await c.auth.mfa.challengeAndVerify({ factorId, code: totp.generate() }), 'authenticator code');
}

if (mode === 'seed') {
  const tag = randomBytes(3).toString('hex');
  const customer = { email: `drill-customer-${tag}@example.test`, password: randomBytes(12).toString('base64url') };
  const staff = { email: `drill-staff-${tag}@example.test`, password: randomBytes(12).toString('base64url') };

  must(await service.auth.admin.createUser({
    email: customer.email, password: customer.password, email_confirm: true,
    user_metadata: { role: 'customer', full_name: 'Fake Drill Customer', phone: `+2519${String(randomInt(0, 1e8)).padStart(8, '0')}` },
  }), 'create customer');
  const claim = randomBytes(24).toString('hex');
  must(await service.from('pending_admins').upsert({ email: staff.email, claim }), 'pending admin');
  const created = must(await service.auth.admin.createUser({
    email: staff.email, password: staff.password, email_confirm: true,
    user_metadata: { full_name: 'Fake Drill Staff', admin_claim: claim }, app_metadata: { freight_role: 'admin' },
  }), 'create staff');
  must(await service.from('staff_permissions').insert({ user_id: created.user.id, permission: 'review_shipments' }), 'permission');

  // The staff member sets up an authenticator app (its secret must survive the restore).
  const staffClient = await signIn(staff.email, staff.password);
  const enrolled = must(await staffClient.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'drill' }), 'enrol');
  await mfa(staffClient, enrolled.totp.secret, enrolled.id);
  staff.totpSecret = enrolled.totp.secret;
  staff.factorId = enrolled.id;

  // The customer books and uploads a goods photo (a private file).
  const customerClient = await signIn(customer.email, customer.password);
  const inDays = (d) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
  const [booking] = must(await customerClient.rpc('customer_submit_shipment', { p: {
    goods_description: 'Fake drill: 10 boxes', cargo_category: 'general_goods', weight_kg: 100, quantity: 10,
    pickup_region: 'addis_ababa', pickup_city: 'Addis Ababa', delivery_region: 'oromia', delivery_city: 'Adama',
    preferred_collection_date: inDays(3), preferred_window: 'morning', entitlement_confirmed: true,
  } }), 'submit shipment');
  const photoPath = `${booking.id}/drill-${tag}.png`;
  must(await customerClient.storage.from('shipment-photos').upload(photoPath, PHOTO, { contentType: 'image/png' }), 'upload photo');
  must(await staffClient.rpc('admin_set_shipment_note', { p_shipment_id: booking.id, p_note: 'Fake drill note' }), 'staff note');

  writeFileSync(stateFile, JSON.stringify({ customer, staff, shipmentId: booking.id, reference: booking.reference, photoPath }, null, 2), { mode: 0o600 });
  console.log(`Seeded: booking ${booking.reference}, one private photo, a staff member with an authenticator app.`);
} else {
  const s = JSON.parse(readFileSync(stateFile, 'utf8'));
  console.log('=== Restore drill: the restored install behaves like the original ===');

  const customerClient = await signIn(s.customer.email, s.customer.password);
  check(true, 'the customer signs in with their old password');
  const { data: mine } = await customerClient.from('shipments').select('reference').eq('id', s.shipmentId);
  check(mine?.[0]?.reference === s.reference, `the customer sees their booking ${s.reference}`);
  const photo = await customerClient.storage.from('shipment-photos').download(s.photoPath);
  check(!photo.error && Buffer.from(await photo.data.arrayBuffer()).equals(PHOTO), 'the customer opens their photo, byte for byte the same');

  const stranger = await client().storage.from('shipment-photos').download(s.photoPath);
  check(!!stranger.error, 'a visitor who is not signed in cannot fetch the private photo');
  const unsigned = await fetch(`${url}/storage/v1/object/public/shipment-photos/${s.photoPath}`);
  check(!unsigned.ok, `the photo has no public address (HTTP ${unsigned.status})`);
  const signed = must(await customerClient.storage.from('shipment-photos').createSignedUrl(s.photoPath, 60), 'signed link');
  check((await fetch(signed.signedUrl)).ok, 'a short-lived signed link works');

  const staffClient = await signIn(s.staff.email, s.staff.password);
  const before = await staffClient.from('shipments').select('id').eq('id', s.shipmentId);
  check((before.data ?? []).length === 0, 'staff without the authenticator step see nothing');
  await mfa(staffClient, s.staff.totpSecret, s.staff.factorId);
  const after = await staffClient.from('shipments').select('id').eq('id', s.shipmentId);
  check((after.data ?? []).length === 1, 'staff pass the authenticator step with their old app and see the booking');
  const note = await staffClient.from('shipment_staff_notes').select('note').eq('shipment_id', s.shipmentId);
  check(note.data?.[0]?.note === 'Fake drill note', 'the staff note came back');
  const customerNote = await customerClient.from('shipment_staff_notes').select('note');
  check((customerNote.data ?? []).length === 0, 'the customer still cannot read staff notes');
  console.log('Restore drill passed.');
}
