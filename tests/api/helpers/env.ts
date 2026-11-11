// Reads the root .env for API tests. Tests run against the Supabase dev project (fake data only).
// The service role key is used here only to create and delete fake test users (allowed: local scripts/tests).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..', '..');

function readEnv(): Record<string, string> {
  const path = join(root, '.env');
  if (!existsSync(path)) return {};
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .filter((l) => l.trim() && !l.trim().startsWith('#') && l.includes('='))
      .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
  );
}

const env = { ...readEnv(), ...process.env } as Record<string, string | undefined>;

function required(name: string): string {
  const value = env[name];
  if (!value) throw new Error(`${name} is missing. Fill it in the root .env (see .env.example).`);
  return value;
}

export const SUPABASE_URL = required('SUPABASE_URL');
export const SUPABASE_ANON_KEY = required('SUPABASE_ANON_KEY');
export const SUPABASE_SERVICE_ROLE_KEY = required('SUPABASE_SERVICE_ROLE_KEY');
