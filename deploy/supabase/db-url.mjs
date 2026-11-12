// Prints the Postgres connection string for a self-hosted Supabase install on this machine,
// built from that install's .env. The output contains the database password: use it through
// command substitution, never echo it into logs.
//
// Usage: node deploy/supabase/db-url.mjs <supabase-project-dir>
//
// The connection goes through the pooler in session mode on 127.0.0.1 (see
// docker-compose.freight.yml: the database ports listen on the server itself only).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: node deploy/supabase/db-url.mjs <supabase-project-dir>');
  process.exit(1);
}

const env = Object.fromEntries(
  readFileSync(join(dir, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.trim().startsWith('#') && line.includes('='))
    .map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim()]),
);

for (const name of ['POSTGRES_PASSWORD', 'POOLER_TENANT_ID', 'POSTGRES_PORT', 'POSTGRES_DB']) {
  if (!env[name]) {
    console.error(`${name} is missing in ${join(dir, '.env')}`);
    process.exit(1);
  }
}

const user = encodeURIComponent(`postgres.${env.POOLER_TENANT_ID}`);
const password = encodeURIComponent(env.POSTGRES_PASSWORD);
process.stdout.write(`postgresql://${user}:${password}@127.0.0.1:${env.POSTGRES_PORT}/${env.POSTGRES_DB}?sslmode=disable`);
