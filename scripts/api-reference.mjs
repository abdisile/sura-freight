// Writes docs/API.md: every database function the apps can call, generated from the live database so it
// cannot drift from what is deployed (M8.9). Who may call each function and which error codes it can
// return are read from the function's own code; only the one-line purpose is written here by hand.
//
// Usage: npm run docs:api            (connection as for npm run db:test:remote)
//        npm run docs:api -- --check (fails if a function has no description; used before a release)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const PURPOSE = {
  customer_submit_shipment: 'Create a shipment request. Repeating with the same client_key returns the same booking.',
  customer_booking_timeline: "The booking's status steps with times (no names, no staff notes).",
  customer_accept_quote: 'Accept the price; the booking then waits for payment.',
  customer_submit_payment: 'Report a payment with its proof. It never marks the booking paid; staff verify. Same idempotency key = same result.',
  customer_payments: "The customer's own payments for a booking, without staff flags or notes.",
  shipment_latest_location: 'Latest truck position for the customer (only while on the way), with a stale flag.',
  driver_required_documents: 'Which documents a driver must upload before review.',
  driver_submit_for_review: 'Send the driver registration to staff; lists what is missing if incomplete.',
  driver_withdraw_bid: 'Withdraw an own bid while bidding is open (if allowed by settings).',
  driver_assignment_details: 'The job for the assigned driver: exact places, directions and receipts only once released (after payment).',
  driver_assignment_money: 'Agreed price, advance and balance for the assigned driver (never the fee or customer total).',
  driver_confirm_collection: 'Goods collected. Only after the payment is verified and the advance recorded.',
  driver_start_journey: 'Start the journey (position sharing begins).',
  driver_submit_delivery: 'Submit the delivery with photos and the recipient; staff confirm it.',
  admin_start_review: 'Start reviewing a submitted request.',
  admin_set_shipment_note: 'Internal staff note on a booking (staff only, never shown to customers or drivers).',
  admin_publish_job: 'Publish a sanitised job for eligible drivers to bid on.',
  admin_select_driver: "Choose a driver's bid; the booking moves to driver selected.",
  admin_send_quote: 'Send the customer total (driver price + fee) with the advance; integer santim.',
  admin_verify_payment: 'Verify or reject a payment against the amount received. Same idempotency key = same result.',
  admin_record_advance: 'Record the advance paid to the driver (once per job). Same idempotency key = same result.',
  confirm_delivery: 'Confirm the delivery, or send it back to the driver with a reason.',
  admin_record_settlement: 'Record the balance paid to the driver after delivery is confirmed (once).',
  admin_review_document: 'Approve or reject one driver document.',
  admin_review_driver: 'Approve, request changes, reject or suspend a driver (checklist and documents required).',
  admin_update_setting: 'Change a setting (type-checked, with a reason; audited).',
  issue_document_access: 'Allow one short-lived link to a driver document; every opening is logged. Used by the document-url function.',
  issue_shipment_file_access: 'Allow one short-lived link to a goods photo or receipt; logged. Used by the document-url function.',
  finalise_driver_document: 'Record an uploaded driver document after its type was checked (upload-finalise function only).',
  finalise_shipment_file: 'Record an uploaded goods photo or receipt (upload-finalise function only).',
  finalise_payment_proof: 'Record an uploaded payment proof (upload-finalise function only).',
  finalise_delivery_evidence: 'Record an uploaded delivery photo (upload-finalise function only).',
  phone_sign_in_lookup: 'Find the account for a phone number, with failed-attempt limits (phone-sign-in function only).',
  phone_sign_in_record: 'Record a phone sign-in attempt (phone-sign-in function only).',
  purge_test_shipments: 'Remove fake test bookings (@example.test accounts only; test scripts).',
};

function loadEnv() {
  const path = join(root, '.env');
  const file = existsSync(path)
    ? Object.fromEntries(
        readFileSync(path, 'utf8')
          .split(/\r?\n/)
          .filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('='))
          .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
      )
    : {};
  return { ...file, ...process.env };
}
const env = loadEnv();
let url = env.SUPABASE_DB_URL;
if (!url) {
  const pooler = join(root, 'supabase/.temp/pooler-url');
  if (!existsSync(pooler) || !env.SUPABASE_DB_PASSWORD) throw new Error('Set SUPABASE_DB_URL, or link the project and set SUPABASE_DB_PASSWORD.');
  const u = new URL(readFileSync(pooler, 'utf8').trim());
  u.password = env.SUPABASE_DB_PASSWORD;
  url = u.toString();
}
const host = new URL(url).hostname;
const client = new pg.Client({ connectionString: url, ssl: ['localhost', '127.0.0.1'].includes(host) ? false : { rejectUnauthorized: false } });
await client.connect();
const { rows } = await client.query(`
  select p.proname as name, pg_get_function_identity_arguments(p.oid) as args, pg_get_function_result(p.oid) as returns,
         pg_get_functiondef(p.oid) as def, has_function_privilege('authenticated', p.oid, 'execute') as signed_in
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind = 'f' order by p.proname`);
const { rows: [{ version }] } = await client.query('select max(version) as version from supabase_migrations.schema_migrations');
await client.end();

const uniq = (list) => [...new Set(list)];
function who(def, signedIn) {
  if (!signedIn || /auth\.role\(\) is distinct from 'service_role'/.test(def)) return 'Server only (service role)';
  const parts = [];
  if (/app\.role\(\) is distinct from 'customer'|customer_id is distinct from auth\.uid\(\)|customer_id <> auth\.uid\(\)|customer_id = auth\.uid\(\)/.test(def)) parts.push("the booking's customer");
  if (/my_assignment|driver_id = auth\.uid\(\)|driver_id is distinct from auth\.uid\(\)|app\.role\(\) is distinct from 'driver'|app\.role\(\) <> 'driver'|user_id = auth\.uid\(\)/.test(def)) parts.push('the driver (own records)');
  const perms = uniq([...def.matchAll(/has_perm\('([a-z_]+)'/g)].map((m) => m[1]));
  if (perms.length) parts.push(`staff with ${perms.map((p) => `\`${p}\``).join(' or ')} (+ MFA)`);
  else if (/app\.is_admin\(\)/.test(def)) parts.push('staff (+ MFA)');
  if (!parts.length) return 'Signed-in users (checked inside)';
  const text = parts.join(', or ');
  return text[0].toUpperCase() + text.slice(1);
}
const hints = (def) => uniq([...def.matchAll(/hint\s*=\s*'([a-z_]+)'/g)].map((m) => m[1])).sort();

const missing = rows.filter((r) => !PURPOSE[r.name]).map((r) => r.name);
if (process.argv.includes('--check') && missing.length) {
  console.error(`No description in scripts/api-reference.mjs for: ${missing.join(', ')}`);
  process.exit(1);
}

const groups = [
  ['Customers', (r) => r.name.startsWith('customer_') || r.name === 'shipment_latest_location'],
  ['Drivers', (r) => r.name.startsWith('driver_')],
  ['Staff (admin website)', (r) => r.name.startsWith('admin_') || r.name === 'confirm_delivery'],
  ['Used by Edge Functions and scripts', () => true],
];
const done = new Set();
let md = `# API reference

**Generated** by \`npm run docs:api\` from the database at migration \`${version}\`. Do not edit by hand.

Everything goes through Supabase with the publishable (anon) key and the user's own session; row security decides what each query returns (\`docs/ARCHITECTURE.md\` sections 2–3 for the rules per role, \`docs/SECURITY_REVIEW.md\` for how they were checked). Tables are read with normal queries (\`from('table').select(...)\`); every change to status, prices, payments or payouts goes through the functions below (\`rpc(name, args)\`), which check the caller and the state machine and write an audit row.

Errors come back as \`{ code, message, hint }\`. \`code\` 42501 means "not allowed"; the \`hint\` values listed per function are stable and translated in the apps (\`packages/shared/src/api\`, \`packages/shared/src/errors.ts\`).

`;
for (const [title, test] of groups) {
  const list = rows.filter((r) => !done.has(r.name) && test(r));
  if (!list.length) continue;
  md += `## ${title}\n\n`;
  for (const r of list) {
    done.add(r.name);
    md += `### \`${r.name}\`\n\n${PURPOSE[r.name] ?? '*(no description: add one in scripts/api-reference.mjs)*'}\n\n`;
    md += `- **Who:** ${who(r.def, r.signed_in)}\n`;
    md += `- **Arguments:** ${r.args ? `\`${r.args}\`` : 'none'}\n`;
    md += `- **Returns:** \`${r.returns}\`\n`;
    const h = hints(r.def);
    if (h.length) md += `- **Error hints:** ${h.map((x) => `\`${x}\``).join(', ')}\n`;
    md += '\n';
  }
}

md += '## Edge Functions\n\nCalled at `<SUPABASE_URL>/functions/v1/<name>` with `Authorization: Bearer <user session or anon key>`. Each runs the database functions above as the caller or, where marked, as the server.\n\n';
const fnDir = join(root, 'supabase/functions');
for (const name of readdirSync(fnDir).filter((n) => !n.startsWith('_')).sort()) {
  const src = readFileSync(join(fnDir, name, 'index.ts'), 'utf8');
  const header = src.split('\n').filter((l, i, all) => all.slice(0, i + 1).every((x) => x.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, ''));
  md += `### \`${name}\`\n\n\`\`\`text\n${header.join('\n').trim()}\n\`\`\`\n\n`;
}

writeFileSync(join(root, 'docs/API.md'), md);
console.log(`docs/API.md written: ${rows.length} functions, ${missing.length} without a description.`);
