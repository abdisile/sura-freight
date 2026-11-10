// Fails if en / om / am do not have exactly the same keys, or if any value is empty.
// Reports how many strings still need fluent-speaker review (D-48).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../packages/shared/src/i18n');
const langs = ['en', 'om', 'am'];

function flatten(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? flatten(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]],
  );
}

const maps = Object.fromEntries(
  langs.map((l) => [l, new Map(flatten(JSON.parse(readFileSync(join(dir, `locales/${l}.json`), 'utf8'))))]),
);
const review = JSON.parse(readFileSync(join(dir, 'review-status.json'), 'utf8'));

let failed = false;
const enKeys = [...maps.en.keys()];
for (const l of langs) {
  const keys = maps[l];
  const missing = enKeys.filter((k) => !keys.has(k));
  const extra = [...keys.keys()].filter((k) => !maps.en.has(k));
  const empty = [...keys].filter(([, v]) => typeof v !== 'string' || !v.trim()).map(([k]) => k);
  for (const [label, list] of [['missing', missing], ['extra', extra], ['empty', empty]]) {
    if (list.length) {
      failed = true;
      console.error(`[i18n] ${l}: ${label} keys: ${list.join(', ')}`);
    }
  }
  const needs = review[l]?.needsReview ?? [];
  const count = needs.includes('*') ? keys.size : needs.length;
  if (count) console.log(`[i18n] ${l}: ${count} string(s) need fluent-speaker review.`);
}

if (failed) process.exit(1);
console.log(`[i18n] OK: ${enKeys.length} keys present in ${langs.join(', ')}.`);
