// Writes apps/desktop/THIRD_PARTY_NOTICES.md: every package in the production dependency closure
// of the desktop app, with its version and licence. Run after changing apps/desktop dependencies:
//   pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts
//   node tools/licenses/generate.mjs
// No dependencies; it walks the pnpm node_modules layout. Platform-specific optional binaries are
// listed only when they are installed for the machine that runs it, so there is no CI check that
// compares the output.
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const appDir = join(root, 'apps', 'desktop');
const outFile = join(appDir, 'THIRD_PARTY_NOTICES.md');
const appPkg = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8'));

const read = (dir) => JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));

// Package directory for a dependency of the package at `fromDir` (pnpm links siblings), or null
// when it is an optional dependency that was not installed on this platform.
function resolveDep(fromDir, name) {
  let dir = fromDir;
  // Walk up node_modules folders like Node does.
  for (;;) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return realpathSync(candidate);
    const sibling = join(dir, '..', name);
    if (name.startsWith('@') === false && existsSync(join(sibling, 'package.json')))
      return realpathSync(sibling);
    const parent = dirname(dir);
    // Never look above the desktop app: the root workspace's packages are not part of it.
    if (parent === dir || dir === appDir) return null;
    dir = parent;
  }
}

const seen = new Map();
const missing = new Set();
function visit(dir) {
  const real = realpathSync(dir);
  if (seen.has(real)) return;
  const pkg = read(real);
  seen.set(real, pkg);
  for (const group of [pkg.dependencies, pkg.optionalDependencies]) {
    for (const name of Object.keys(group ?? {})) {
      const next = resolveDep(real, name);
      if (next) visit(next);
      else missing.add(`${name} (from ${pkg.name})`);
    }
  }
}

for (const name of Object.keys(appPkg.dependencies ?? {})) {
  const dir = join(appDir, 'node_modules', name);
  if (!existsSync(join(dir, 'package.json')))
    throw new Error(
      `${name} is not installed; run pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts`,
    );
  visit(dir);
}

const licenseOf = (pkg) => {
  const l = pkg.license ?? pkg.licenses;
  if (typeof l === 'string') return l;
  if (Array.isArray(l)) return l.map((x) => x.type ?? x).join(' OR ');
  if (l && typeof l === 'object') return l.type ?? 'UNKNOWN';
  return 'UNKNOWN';
};
const repoOf = (pkg) => {
  const r = typeof pkg.repository === 'string' ? pkg.repository : (pkg.repository?.url ?? '');
  return r
    .replace(/^git\+/, '')
    .replace(/\.git$/, '')
    .replace(/^git:\/\//, 'https://');
};

const rows = [...seen.values()]
  .filter((p) => p.name !== appPkg.name)
  .map((p) => ({ name: p.name, version: p.version, license: licenseOf(p), repo: repoOf(p) }))
  .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

const byLicense = new Map();
for (const r of rows) byLicense.set(r.license, (byLicense.get(r.license) ?? 0) + 1);

const lines = [
  '# Third-party notices',
  '',
  'Tricia is MIT licensed (see LICENSE). The desktop app includes the open source packages below,',
  'found by walking the production dependencies of `apps/desktop`. Each is used under its own',
  'licence; the licence text ships in the package. Regenerate with',
  '`node tools/licenses/generate.mjs` after changing the dependencies. Platform-specific optional',
  'binaries appear only when they were installed on the machine that generated this file.',
  '',
  '## Licences in use',
  '',
  ...[...byLicense.entries()].sort().map(([l, n]) => `- ${l}: ${n}`),
  '',
  '## Packages',
  '',
  '| Package | Version | Licence | Source |',
  '| --- | --- | --- | --- |',
  ...rows.map((r) => `| ${r.name} | ${r.version} | ${r.license} | ${r.repo || ''} |`),
  '',
];
const text = lines.join('\n');

writeFileSync(outFile, text);
console.log(`wrote ${outFile} (${rows.length} packages)`);
if (missing.size) console.log(`not installed on this platform (optional): ${missing.size}`);
