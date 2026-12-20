import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  applyOverlay,
  copyBuildSnapshot,
  fingerprintBuild,
  parseArgs,
  sealPrepared,
  verifyPrepared,
} from '../dev.mjs';

const version = '0.79.5';
const manifest = { name: '@happyvertical/smrt-core', version, exports: { '.': './dist/index.js' } };

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'tricia-dev-overlay-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'source/packages/core');
  const modules = join(root, 'installed/node_modules');
  const packagePath = (suffix) =>
    join(modules, '.pnpm', `cohort${suffix}`, 'node_modules/@happyvertical/smrt-core');
  const targets = [packagePath('1'), packagePath('2')];
  const original = join(root, 'published-index.js');
  writeFileSync(original, 'published');
  for (const target of targets) {
    mkdirSync(join(target, 'dist'), { recursive: true });
    writeFileSync(join(target, 'package.json'), JSON.stringify(manifest));
    linkSync(original, join(target, 'dist/index.js'));
  }
  mkdirSync(join(source, 'dist'), { recursive: true });
  writeFileSync(join(source, 'package.json'), JSON.stringify(manifest));
  writeFileSync(join(source, 'dist/index.js'), 'development');
  return { root, source, modules, targets, original };
}

test('overlay replaces all installed instances without modifying the published hardlink', (t) => {
  const { root, modules, targets, original } = fixture(t);
  applyOverlay(modules, join(root, 'source'), ['core'], version);
  for (const target of targets) {
    assert.equal(readFileSync(join(target, 'dist/index.js'), 'utf8'), 'development');
    assert.deepEqual(JSON.parse(readFileSync(join(target, 'package.json'), 'utf8')), manifest);
  }
  assert.equal(readFileSync(original, 'utf8'), 'published');
});

test('overlay rejects unbuilt, incompatible, or unapproved packages', (t) => {
  const { root, source, modules, original } = fixture(t);
  const apply = (names) => applyOverlay(modules, join(root, 'source'), names, version);
  assert.throws(() => apply(['inventory']), /Unsupported overlay/);
  writeFileSync(join(source, 'package.json'), JSON.stringify({ ...manifest, version: '0.79.6' }));
  assert.throws(() => apply(['core']), /locked 0.79.5/);
  writeFileSync(join(source, 'package.json'), JSON.stringify({ ...manifest, exports: {} }));
  assert.throws(() => apply(['core']), /changes published exports/);
  writeFileSync(join(source, 'package.json'), JSON.stringify(manifest));
  rmSync(join(source, 'dist/index.js'));
  assert.throws(() => apply(['core']), /Build SMRT core/);
  assert.equal(readFileSync(original, 'utf8'), 'published');
});

test('runner controls require an explicit local overlay and valid loopback port', () => {
  assert.equal(parseArgs(['start', '--port', '4798']).port, 4798);
  assert.equal(parseArgs(['access', '--port', '4793']).port, 4793);
  assert.equal(parseArgs(['approve-access', 'ABCDEF111111']).accessCode, 'ABCDEF111111');
  assert.throws(() => parseArgs(['approve-access', 'bad-code']), /browser pairing code/);
  assert.equal(parseArgs(['access-stop']).action, 'access-stop');
  assert.throws(() => parseArgs(['refresh', '--port', '0']), /Port must be/);
  assert.throws(() => parseArgs(['refresh', '--package', 'core']), /Use --overlay/);
  assert.throws(() => parseArgs(['stop', '--port', '4798']), /Options require/);
  assert.throws(
    () => parseArgs(['refresh', '--overlay', '.', '--package', 'unknown']),
    /Unknown overlay/,
  );
  assert.deepEqual(parseArgs(['refresh', '--overlay', '.', '--package', 'core']).names, ['core']);
});

test('prepared preview seals exact artifact contents and dirty source changes', (t) => {
  const { root, source } = fixture(t);
  const checkout = join(root, 'checkout');
  mkdirSync(checkout);
  const runGit = (args) => execFileSync('git', args, { cwd: checkout, stdio: 'ignore' });
  runGit(['init', '-q']);
  writeFileSync(join(checkout, 'source.ts'), 'published source');
  runGit(['add', 'source.ts']);
  runGit([
    '-c',
    'user.name=Dev test',
    '-c',
    'user.email=dev@example.invalid',
    'commit',
    '-qm',
    'fixture',
  ]);
  writeFileSync(join(checkout, 'source.ts'), 'development source');
  const prepared = join(root, 'source');
  const names = ['core'];
  const metadata = sealPrepared(checkout, prepared, names);
  assert.equal(metadata.source.dirty, true);
  assert.notEqual(metadata.source.revision, metadata.source.base);
  assert.match(metadata.packages.core, /^[0-9a-f]{64}$/);
  assert.deepEqual(verifyPrepared(checkout, prepared, names), metadata);
  writeFileSync(join(source, 'dist/index.js'), 'modified artifact');
  assert.throws(() => verifyPrepared(checkout, prepared, names), /changed after sealing/);
  sealPrepared(checkout, prepared, names);
  writeFileSync(join(checkout, 'untracked.ts'), 'new source');
  assert.throws(() => verifyPrepared(checkout, prepared, names), /changed after sealing/);
});

test('promotion copies an exact build snapshot and rejects links outside it', (t) => {
  const { root } = fixture(t);
  const source = join(root, 'build-snapshot');
  const destination = join(root, 'promotion');
  mkdirSync(source);
  mkdirSync(destination);
  writeFileSync(join(source, 'build.js'), 'development build');
  symlinkSync('build.js', join(source, 'entry.js'));
  assert.match(copyBuildSnapshot(source, destination), /^[0-9a-f]{64}$/);
  assert.equal(readFileSync(join(destination, 'entry.js'), 'utf8'), 'development build');
  writeFileSync(join(destination, 'build.js'), 'owner snapshot');
  assert.equal(readFileSync(join(source, 'entry.js'), 'utf8'), 'development build');
  symlinkSync('../published-index.js', join(source, 'escape.js'));
  assert.throws(() => copyBuildSnapshot(source, destination), /escapes its private build/);
  assert.equal(parseArgs(['promote', '--from-instance', 'qa']).fromInstance, 'qa');
  assert.throws(() => parseArgs(['promote']), /different named/);
});

test('QA fingerprint distinguishes exact Tricia builds sharing the same prepared overlay', (t) => {
  const { root } = fixture(t);
  const desktop = join(root, 'candidate/apps/desktop');
  mkdirSync(desktop, { recursive: true });
  writeFileSync(join(desktop, 'build.js'), 'development build');
  const preparedFingerprint = 'c'.repeat(64);
  const build = { desktop, prepared: {}, preparedFingerprint };
  const first = fingerprintBuild({ ...build, commit: 'a'.repeat(40) });
  const second = fingerprintBuild({ ...build, commit: 'b'.repeat(40) });
  assert.equal(first.snapshotDigest, second.snapshotDigest);
  assert.notEqual(first.qaFingerprint, second.qaFingerprint);
  assert.equal(first.preparedFingerprint, preparedFingerprint);
  assert.deepEqual(fingerprintBuild(first), first);
});

test('catalog provenance validates selected source and artifact hashes, ignoring unrelated scratch files', (t) => {
  const { root, source } = fixture(t);
  const checkout = join(realpathSync(root), 'checkout');
  mkdirSync(checkout);
  const git = (args) => execFileSync('git', args, { cwd: checkout });
  git(['init', '-q']);
  const sourcePath = join(checkout, 'source.ts');
  writeFileSync(sourcePath, 'original source');
  git(['add', 'source.ts']);
  git([
    '-c',
    'user.name=Dev test',
    '-c',
    'user.email=dev@example.invalid',
    'commit',
    '-qm',
    'fixture',
  ]);
  writeFileSync(sourcePath, 'development source');
  const prepared = join(realpathSync(root), 'source');
  const digest = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
  const names = ['core'];
  writeFileSync(
    join(prepared, 'catalog-provenance.json'),
    JSON.stringify({
      source_root: checkout,
      base_head: git(['rev-parse', 'HEAD']).toString().trim(),
      published_base_head: 'd'.repeat(40),
      source_sha256: { 'source.ts': digest(sourcePath) },
      artifact_sha256: { 'packages/core/dist/index.js': digest(join(source, 'dist/index.js')) },
    }),
  );
  const metadata = sealPrepared(checkout, prepared, names);
  assert.equal(metadata.source.scope, 'catalog-provenance');
  assert.equal(metadata.publishedBase, 'd'.repeat(40));
  assert.notEqual(metadata.source.base, metadata.publishedBase);
  assert.equal(metadata.source.files, 1);
  assert.equal(metadata.source.dirty, true);
  writeFileSync(join(checkout, 'temporary-scratch.txt'), 'transient data');
  assert.deepEqual(verifyPrepared(checkout, prepared, names), metadata);
  writeFileSync(sourcePath, 'changed source');
  assert.throws(() => verifyPrepared(checkout, prepared, names), /file hash does not match/);
  writeFileSync(sourcePath, 'development source');
  writeFileSync(join(source, 'dist/index.js'), 'changed artifact');
  assert.throws(() => verifyPrepared(checkout, prepared, names), /file hash does not match/);
});
