// Downloads a finished EAS Android build and attaches it to a GitHub release under a readable file
// name. EAS always names its downloads "application-<build id>.apk" and has no setting to change that.
// The repository is private, so only people with access can download it.
// Needs: eas-cli (signed in) and the GitHub CLI `gh` (signed in).
// Usage: node scripts/publish-apk.mjs <eas build id>
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const id = process.argv[2];
if (!/^[0-9a-f-]{36}$/.test(id ?? '')) {
  console.error('Usage: node scripts/publish-apk.mjs <eas build id>');
  process.exit(1);
}
// npx is a script on Windows and needs a shell; gh is a real program and gets its arguments untouched.
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', shell: cmd === 'npx' && process.platform === 'win32', ...opts });

const build = JSON.parse(run('npx', ['eas-cli@latest', 'build:view', id, '--json'], { cwd: 'apps/mobile' }));
if (build.status !== 'FINISHED' || build.platform !== 'ANDROID' || !build.artifacts?.buildUrl?.endsWith('.apk')) {
  console.error(`Build ${id} is not a finished Android APK (status ${build.status}).`);
  process.exit(1);
}
const profile = build.buildProfile ?? 'preview';
const label = profile.charAt(0).toUpperCase() + profile.slice(1);
const file = `Freight-Ethiopia-${label}-${build.appVersion}-${build.appBuildVersion}.apk`;
const dir = mkdtempSync(join(tmpdir(), 'apk-'));
const path = join(dir, file);

const res = await fetch(build.artifacts.buildUrl);
if (!res.ok) throw new Error(`Download failed: ${res.status}`);
writeFileSync(path, Buffer.from(await res.arrayBuffer()));
console.log(`Downloaded ${file}`);

const tag = `app-${profile}-${build.appVersion}-${build.appBuildVersion}`;
const commit = build.gitCommitHash ? ` from commit ${build.gitCommitHash.slice(0, 7)}` : '';
run('gh', [
  'release', 'create', tag, path,
  '--prerelease',
  '--title', `Freight Ethiopia ${label} ${build.appVersion} (${build.appBuildVersion}) for Android`,
  '--notes', `Android test build${commit}. Dev project with fake data only. On the phone: open this page, download ${file}, allow installs from your browser, then open the file. It installs over earlier test builds.`,
]);
console.log(`Published release ${tag}`);
