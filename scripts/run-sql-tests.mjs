// Runs the pgTAP files in supabase/tests directly against a Postgres database, without Docker.
// Used for: the cloud dev project from a machine without Docker (`npm run db:test:remote`),
// and the self-hosted Supabase portability check in CI.
// Each test file wraps itself in begin/rollback, so nothing it creates is kept.
//
// Connection, first match wins:
//   1. SUPABASE_DB_URL (environment variable, or root .env)
//   2. the linked project's pooler URL (supabase/.temp/pooler-url, written by `supabase link`)
//      plus SUPABASE_DB_PASSWORD
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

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

function connectionString(env) {
  if (env.SUPABASE_DB_URL) return env.SUPABASE_DB_URL;
  const poolerFile = join(root, 'supabase/.temp/pooler-url');
  if (!existsSync(poolerFile) || !env.SUPABASE_DB_PASSWORD) {
    throw new Error('Set SUPABASE_DB_URL, or run `npx supabase link` and set SUPABASE_DB_PASSWORD in the root .env.');
  }
  const url = new URL(readFileSync(poolerFile, 'utf8').trim());
  url.password = env.SUPABASE_DB_PASSWORD;
  return url.toString();
}

/**
 * A database on this machine (self-hosted, reached on 127.0.0.1) is not encrypted in transit and
 * does not need to be. Supabase cloud requires TLS; its pooler certificate is not in Node's default
 * CA store, so it is not verified here (development only, fake data only).
 */
function sslFor(url) {
  const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
  return ['localhost', '127.0.0.1', '::1'].includes(host) ? false : { rejectUnauthorized: false };
}

const env = { ...loadEnvFile(), ...process.env };
const url = connectionString(env);
const testDir = join(root, 'supabase/tests');
const only = process.argv.slice(2);
const files = readdirSync(testDir)
  .filter((f) => f.endsWith('.sql') && (only.length === 0 || only.some((o) => f.includes(o))))
  .sort();

if (files.length === 0) {
  console.log('No test files matched.');
  process.exit(1);
}

let failures = 0;
let passed = 0;

for (const file of files) {
  const client = new pg.Client({ connectionString: url, ssl: sslFor(url) });
  console.log(`\n# ${file}`);
  let results = 0;
  try {
    await client.connect();
    const response = await client.query(readFileSync(join(testDir, file), 'utf8'));
    const lines = (Array.isArray(response) ? response : [response])
      .flatMap((r) => r.rows ?? [])
      .map((row) => Object.values(row)[0])
      .filter((v) => typeof v === 'string')
      .flatMap((v) => v.split('\n'));
    for (const line of lines) {
      if (/^(ok|not ok|#|\d+\.\.\d+)/.test(line)) console.log(line);
      if (line.startsWith('not ok')) {
        failures++;
        results++;
      } else if (line.startsWith('ok')) {
        passed++;
        results++;
      }
      // pgTAP prints this when the number of tests run differs from the plan, or some failed.
      if (line.startsWith('# Looks like')) failures++;
    }
    // A test file that reports nothing did not actually test anything.
    if (results === 0) {
      failures++;
      console.log(`not ok - ${file} produced no test results`);
    }
  } catch (error) {
    failures++;
    console.log(`not ok - ${file} stopped with an error: ${error.message}`);
    await client.query('rollback').catch(() => {});
  } finally {
    await client.end().catch(() => {});
  }
}

console.log(`\n${passed} passed, ${failures} failed, ${files.length} file(s).`);
process.exit(failures ? 1 : 0);
