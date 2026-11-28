// Finds user-facing text written directly in screens instead of through translation keys (MILESTONES 7.1).
// Checks JSX text between tags and the attributes people read or hear (placeholder, title, alt,
// aria-label, accessibilityLabel, label, hint). Code, numbers, symbols and brand-neutral marks pass.
// Usage: node scripts/check-hardcoded-text.mjs   (exit code 1 when something is found)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dirs = ['apps/web/src', 'apps/mobile/src'];
// Allowed literal texts: placeholders that are formats, not words.
const ALLOW = new Set(['YYYY-MM-DD', 'ETB', 'PDF', 'km', 'kg', 'cm', 'm']);

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (path.endsWith('.tsx')) yield path;
  }
}

const findings = [];
for (const dir of dirs) {
  for (const file of files(join(root, dir))) {
    const text = readFileSync(file, 'utf8');
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      // Text between JSX tags: >Some words<
      for (const m of line.matchAll(/>([^<>{}`]*[A-Za-z]{3,}[^<>{}`]*)</g)) {
        const value = m[1].trim();
        if (!value || ALLOW.has(value) || /^[\s\d.,:;·×→←+\-–—()%/]*$/.test(value)) continue;
        if (/=>|&&|\|\||===|\?\s|\bconst\b|\breturn\b/.test(value)) continue; // code, not text
        if (/^[A-Z][A-Za-z]+$/.test(value) || value.startsWith(':')) continue; // a type name (Promise<…>) or a ternary
        findings.push(`${relative(root, file)}:${i + 1}  text "${value}"`);
      }
      // Readable attributes with a literal string
      for (const m of line.matchAll(/\b(placeholder|title|alt|aria-label|accessibilityLabel|label|hint|subtitle)="([^"]*[A-Za-z]{3,}[^"]*)"/g)) {
        if (ALLOW.has(m[2])) continue;
        findings.push(`${relative(root, file)}:${i + 1}  ${m[1]}="${m[2]}"`);
      }
    });
  }
}

// Ethiopic font (D-47 / M7.4): the app's Latin fonts have no Amharic letters, so every app file
// that shows text must take its font from useTypeface (directly or through ThemedText).
// The website needs no check: every element inherits the body font stack, which ends in Noto Ethiopic.
for (const file of files(join(root, 'apps/mobile/src'))) {
  const text = readFileSync(file, 'utf8');
  if (/<(Text|TextInput)\b/.test(text) && !/useTypeface|ThemedText/.test(text)) {
    findings.push(`${relative(root, file)}  shows text without the Ethiopic-capable font (use useTypeface or ThemedText)`);
  }
}

if (findings.length) {
  console.log(`[text] ${findings.length} possible hard-coded text(s) or font problem(s):`);
  for (const f of findings) console.log(`  ${f}`);
  process.exit(1);
}
console.log('[text] OK: no hard-coded user-facing text found.');
