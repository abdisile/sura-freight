// Translation review spreadsheet (MILESTONES 7.2, 7.3; D-48).
//
//   node scripts/translations.mjs export [file]               -> CSV with key, en, om, am (default docs/translations/review.csv)
//   node scripts/translations.mjs import <file> <om|am> <reviewer name>
//        Takes the corrected column for that language from the CSV, writes it into the locale file,
//        and records the reviewer: the language is then no longer marked "needs review".
//
// The CSV starts with a UTF-8 byte order mark so spreadsheet programs show Ethiopic script correctly.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const localeDir = join(root, 'packages/shared/src/i18n/locales');
const statusFile = join(root, 'packages/shared/src/i18n/review-status.json');
const LANGS = ['en', 'om', 'am'];

const load = (lang) => JSON.parse(readFileSync(join(localeDir, `${lang}.json`), 'utf8'));

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v, key, out);
    else out[key] = String(v);
  }
  return out;
}

function setPath(obj, key, value) {
  const parts = key.split('.');
  let node = obj;
  for (const p of parts.slice(0, -1)) node = node[p] ??= {};
  node[parts.at(-1)] = value;
}

const csvCell = (value) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ''));
}

const [command, ...args] = process.argv.slice(2);

if (command === 'export') {
  const file = args[0] ?? join(root, 'docs/translations/review.csv');
  const flat = Object.fromEntries(LANGS.map((l) => [l, flatten(load(l))]));
  const lines = [['key', ...LANGS].join(',')];
  for (const key of Object.keys(flat.en).sort()) lines.push([key, ...LANGS.map((l) => flat[l][key] ?? '')].map(csvCell).join(','));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `﻿${lines.join('\r\n')}\r\n`);
  console.log(`[i18n] Exported ${lines.length - 1} keys to ${file}`);
} else if (command === 'import') {
  const [file, lang, ...name] = args;
  const reviewer = name.join(' ').trim();
  if (!file || !['om', 'am'].includes(lang) || !reviewer) {
    console.error('Usage: node scripts/translations.mjs import <file.csv> <om|am> <reviewer name>');
    process.exit(1);
  }
  const rows = parseCsv(readFileSync(file, 'utf8').replace(/^﻿/, ''));
  const header = rows.shift();
  const keyCol = header.indexOf('key');
  const langCol = header.indexOf(lang);
  if (keyCol < 0 || langCol < 0) throw new Error(`The CSV needs "key" and "${lang}" columns.`);
  const known = flatten(load('en'));
  const locale = load(lang);
  let changed = 0;
  const missing = [];
  for (const row of rows) {
    const key = row[keyCol];
    const value = (row[langCol] ?? '').trim();
    if (!(key in known)) continue; // ignore keys that no longer exist
    if (!value) {
      missing.push(key);
      continue;
    }
    if (flatten(locale)[key] !== value) changed++;
    setPath(locale, key, value);
  }
  writeFileSync(join(localeDir, `${lang}.json`), `${JSON.stringify(locale, null, 2)}\n`);
  const status = JSON.parse(readFileSync(statusFile, 'utf8'));
  status[lang] = { needsReview: missing, reviewer, reviewedAt: new Date().toISOString().slice(0, 10) };
  writeFileSync(statusFile, `${JSON.stringify(status, null, 2)}\n`);
  console.log(`[i18n] ${lang}: ${changed} texts changed; reviewed by ${reviewer}; ${missing.length} still empty (kept as "needs review").`);
} else {
  console.error('Usage: node scripts/translations.mjs export [file] | import <file> <om|am> <reviewer name>');
  process.exit(1);
}
