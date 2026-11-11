// Runs the pgTAP files in supabase/tests against the linked Supabase project WITHOUT Docker.
// Stopgap until Docker Desktop is installed (then use `npm run db:test`, the official runner).
// Each test file wraps itself in begin/rollback, so nothing it creates is kept.
//
// Connection: SUPABASE_DB_URL from the root .env if set, otherwise the linked project's pooler URL
// (supabase/.temp/pooler-url, written by `supabase link`) plus SUPABASE_DB_PASSWORD.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv() {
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
    throw new Error('Run `npx supabase link` first and set SUPABASE_DB_PASSWORD in the root .env.');
  }
  const url = new URL(readFileSync(poolerFile, 'utf8').trim());
  url.password = env.SUPABASE_DB_PASSWORD;
  return url.toString();
}

const env = loadEnv();
const testDir = join(root, 'supabase/tests');
const only = process.argv.slice(2);
const files = readdirSync(testDir)
  .filter((f) => f.endsWith('.sql') && (only.length === 0 || only.some((o) => f.includes(o))))
  .sort();

let failures = 0;
let passed = 0;

for (const file of files) {
  // Dev only: Supabase's pooler certificate is not in Node's default CA store. Production hosting
  // (Ethiopia) will use a verified certificate and a direct connection.
  const client = new pg.Client({ connectionString: connectionString(env), ssl: { rejectUnauthorized: false } });
  await client.connect();
  console.log(`\n# ${file}`);
  try {
    const results = await client.query(readFileSync(join(testDir, file), 'utf8'));
    const lines = (Array.isArray(results) ? results : [results])
      .flatMap((r) => r.rows ?? [])
      .map((row) => Object.values(row)[0])
      .filter((v) => typeof v === 'string')
      .flatMap((v) => v.split('\n'));
    for (const line of lines) {
      if (/^(ok|not ok|#|\d+\.\.\d+)/.test(line)) console.log(line);
      if (line.startsWith('not ok')) failures++;
      else if (line.startsWith('ok')) passed++;
      if (line.startsWith('# Looks like')) failures++;
    }
  } catch (error) {
    failures++;
    console.log(`not ok - ${file} stopped with an error: ${error.message}`);
    await client.query('rollback').catch(() => {});
  } finally {
    await client.end();
  }
}

console.log(`\n${passed} passed, ${failures} failed, ${files.length} file(s).`);
process.exit(failures ? 1 : 0);
