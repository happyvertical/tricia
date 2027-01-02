import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  cpSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import test from 'node:test';
import {
  appleBridgeArguments,
  applyOverlay,
  assertFileKeyCustody,
  buildAppleBridge,
  copyBuildSnapshot,
  fingerprintBuild,
  instanceRoot,
  launchEnvironment,
  optionalAppleBridge,
  parseArgs,
  runPromotion,
  sealPrepared,
  statusLines,
  verifyAppleBridge,
  verifyPrepared,
  withoutLaunchMode,
} from '../dev.mjs';

const version = '0.79.8';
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
  writeFileSync(join(source, 'package.json'), JSON.stringify({ ...manifest, version: '0.79.9' }));
  assert.throws(() => apply(['core']), /locked 0.79.8/);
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
  assert.deepEqual(
    parseArgs([
      'refresh',
      '--overlay',
      '.',
      '--package',
      'core',
      '--package',
      'chat',
      '--package',
      'desktop',
    ]).names,
    ['core', 'chat', 'desktop'],
  );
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

function promotionFixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'tricia-promotion-rollback-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  for (const name of ['profile', 'home', 'operation'])
    mkdirSync(join(directory, name), { mode: 0o700 });
  const writeData = (value) => {
    writeFileSync(join(directory, 'profile/database'), `${value}-profile`);
    writeFileSync(join(directory, 'home/state'), `${value}-home`);
  };
  const readData = (base = directory) => [
    readFileSync(join(base, 'profile/database'), 'utf8'),
    readFileSync(join(base, 'home/state'), 'utf8'),
  ];
  const find = (prefix) =>
    readdirSync(directory)
      .filter((entry) => entry.startsWith(prefix))
      .map((entry) => join(directory, entry));
  writeData('prior');
  return { directory, writeData, readData, find };
}

function createCodexTemp(directory) {
  const tools = join(directory, 'home/.codex/tmp/arg0-macos/codex-arg0-test');
  mkdirSync(tools, { recursive: true });
  writeFileSync(join(directory, 'home/.codex/config.toml'), 'keep');
  for (const name of ['applypatch', 'apply_patch'])
    symlinkSync(join(directory, 'outside'), join(tools, name));
  return tools;
}

test('promotion skips only generated Codex temporary data and leaves live links untouched', async (t) => {
  const { directory, readData, find } = promotionFixture(t);
  const tools = createCodexTemp(directory);
  const outside = join(directory, 'outside');
  writeFileSync(outside, 'outside');
  symlinkSync('state', join(directory, 'home/internal'));
  symlinkSync('../profile', join(directory, 'home/other-tree'));
  symlinkSync('.codex', join(directory, 'home/codex-alias'));
  symlinkSync('codex-alias/config.toml', join(directory, 'home/config'));
  let started = false;
  await runPromotion({
    directory,
    startCandidate: async () => {
      const [backup] = find('before-promotion-');
      assert.deepEqual(readData(backup), ['prior-profile', 'prior-home']);
      assert.equal(readFileSync(join(backup, 'home/.codex/config.toml'), 'utf8'), 'keep');
      assert.equal(readlinkSync(join(backup, 'home/internal')), 'state');
      assert.equal(readlinkSync(join(backup, 'home/other-tree')), '../profile');
      assert.equal(readFileSync(join(backup, 'home/config'), 'utf8'), 'keep');
      assert.ok(!existsSync(join(backup, 'home/.codex/tmp')));
      assert.ok(existsSync(join(backup, 'complete.json')));
      started = true;
    },
    stopCandidate: async () => assert.fail('healthy candidate stopped'),
  });
  assert.ok(started);
  assert.deepEqual(find('before-promotion-'), []);
  assert.equal(readlinkSync(join(tools, 'apply_patch')), outside);
  assert.equal(readFileSync(outside, 'utf8'), 'outside');
});

test('failed candidate restores the verified complete data pair before restarting previous host', async (t) => {
  const { directory, writeData, readData, find } = promotionFixture(t);
  const tools = createCodexTemp(directory);
  let stopped = false;
  let restarted = false;
  await assert.rejects(
    runPromotion({
      directory,
      startCandidate: async () => {
        assert.ok(existsSync(join(directory, 'promotion-recovery.json')));
        writeData('candidate');
        writeFileSync(join(directory, 'home/.codex/config.toml'), 'candidate');
        throw new Error('candidate unhealthy');
      },
      stopCandidate: async () => {
        stopped = true;
      },
      restartPrevious: async () => {
        assert.ok(stopped);
        assert.deepEqual(readData(), ['prior-profile', 'prior-home']);
        assert.equal(readFileSync(join(directory, 'home/.codex/config.toml'), 'utf8'), 'keep');
        assert.ok(!existsSync(join(directory, 'home/.codex/tmp')));
        assert.ok(!existsSync(join(directory, 'promotion-recovery.json')));
        restarted = true;
      },
    }),
    /candidate unhealthy/,
  );
  assert.ok(restarted);
  const [backup] = find('before-promotion-');
  const [failed] = find('failed-promotion-');
  assert.deepEqual(readData(backup), ['prior-profile', 'prior-home']);
  assert.deepEqual(readData(failed), ['candidate-profile', 'candidate-home']);
  assert.ok(!existsSync(join(backup, 'home/.codex/tmp')));
  assert.equal(
    readlinkSync(join(failed, relative(directory, tools), 'applypatch')),
    join(directory, 'outside'),
  );
  assert.equal(statSync(backup).mode & 0o777, 0o700);
  assert.equal(statSync(failed).mode & 0o777, 0o700);
  assert.ok(existsSync(join(backup, 'complete.json')));
});

test('incomplete promotion backup never starts a candidate or restores incomplete data', async (t) => {
  const { directory, readData, find } = promotionFixture(t);
  let restarted = false;
  await assert.rejects(
    runPromotion(
      {
        directory,
        startCandidate: async () => assert.fail('candidate ran after incomplete backup'),
        stopCandidate: async () => assert.fail('no candidate was started'),
        restartPrevious: async () => {
          assert.deepEqual(readData(), ['prior-profile', 'prior-home']);
          restarted = true;
        },
      },
      {
        copy(source, destination, options) {
          if (source === join(directory, 'home')) {
            readFileSync(join(directory, 'private-copy-detail'));
          }
          cpSync(source, destination, options);
        },
      },
    ),
    (error) => {
      assert.match(error.message, /Incomplete pre-promotion backup.*ENOENT/);
      assert.doesNotMatch(error.message, /private-copy-detail/);
      return true;
    },
  );
  assert.ok(restarted);
  const [backup] = find('before-promotion-');
  assert.ok(existsSync(join(backup, 'profile/database')));
  assert.ok(!existsSync(join(backup, 'complete.json')));
  assert.ok(!existsSync(join(directory, 'promotion-recovery.json')));
});

test('failed restoration swap leaves stopped recovery with both candidate data and verified backup', async (t) => {
  const { directory, writeData, readData } = promotionFixture(t);
  let renames = 0;
  let stopped = false;
  await assert.rejects(
    runPromotion(
      {
        directory,
        startCandidate: async () => {
          writeData('candidate');
          throw new Error('candidate unhealthy');
        },
        stopCandidate: async () => {
          stopped = true;
        },
        restartPrevious: async () => assert.fail('previous host began against failed restore'),
      },
      {
        rename(source, destination) {
          assert.ok(stopped);
          if (++renames === 4) throw new Error('second restore install failed');
          renameSync(source, destination);
        },
      },
    ),
    /Promotion recovery required/,
  );
  const marker = JSON.parse(readFileSync(join(directory, 'promotion-recovery.json')));
  assert.deepEqual(readData(marker.backup), ['prior-profile', 'prior-home']);
  assert.deepEqual(readData(), ['candidate-profile', 'candidate-home']);
  assert.deepEqual(readData(marker.staging), ['prior-profile', 'prior-home']);
  assert.ok(existsSync(join(marker.backup, 'complete.json')));
  assert.ok(existsSync(marker.failed));
});

test('promotion backup rejects data links outside the two verified data trees', async (t) => {
  const { directory, readData } = promotionFixture(t);
  writeFileSync(join(directory, 'outside'), 'not part of owner data backup');
  symlinkSync('../outside', join(directory, 'profile/escaped'));
  let restarted = false;
  await assert.rejects(
    runPromotion({
      directory,
      startCandidate: async () => assert.fail('candidate started with an incomplete backup'),
      stopCandidate: async () => assert.fail('candidate never started'),
      restartPrevious: async () => {
        assert.deepEqual(readData(), ['prior-profile', 'prior-home']);
        restarted = true;
      },
    }),
    /Incomplete pre-promotion backup/,
  );
  assert.ok(restarted);
});

for (const path of ['home/.codex/tmp', 'home/.codex/tmp-other', 'profile/.codex/tmp']) {
  test(`promotion rejects a linked ${path} without exposing the link target`, async (t) => {
    const { directory, find } = promotionFixture(t);
    const link = join(directory, path);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(join(directory, 'private-target'), link);
    await assert.rejects(
      runPromotion({
        directory,
        startCandidate: async () => assert.fail('candidate started with an unsafe link'),
        stopCandidate: async () => assert.fail('candidate never started'),
      }),
      (error) => {
        assert.match(error.message, /Incomplete pre-promotion backup.*escaping symlink/);
        assert.doesNotMatch(error.message, /private-target/);
        return true;
      },
    );
    assert.ok(!existsSync(join(find('before-promotion-')[0], 'complete.json')));
  });
}

test('promotion refuses a retained link into excluded temporary data', async (t) => {
  const { directory } = promotionFixture(t);
  createCodexTemp(directory);
  symlinkSync('tmp/arg0-macos', join(directory, 'home/.codex/commands'));
  await assert.rejects(
    runPromotion({
      directory,
      startCandidate: async () => assert.fail('candidate started with a link into temporary data'),
      stopCandidate: async () => assert.fail('candidate never started'),
    }),
    /Symlink points into excluded Codex temporary data/,
  );
});

for (const target of [
  'codex-alias/tmp/arg0-macos',
  'codex-alias/tmp/missing',
  'codex-alias/tmp/../config.toml',
]) {
  test(`promotion refuses indirect temporary data access through ${target}`, async (t) => {
    const { directory } = promotionFixture(t);
    createCodexTemp(directory);
    symlinkSync('.codex', join(directory, 'home/codex-alias'));
    symlinkSync(target, join(directory, 'home/commands'));
    await assert.rejects(
      runPromotion({
        directory,
        startCandidate: async () =>
          assert.fail('candidate started with a link into temporary data'),
        stopCandidate: async () => assert.fail('candidate never started'),
      }),
      /Symlink points into excluded Codex temporary data/,
    );
  });
}

test('promotion rejects a link that escapes after resolving an alias and parent segments', async (t) => {
  const { directory } = promotionFixture(t);
  symlinkSync('../profile', join(directory, 'home/alias'));
  symlinkSync('alias/../outside', join(directory, 'home/commands'));
  await assert.rejects(
    runPromotion({
      directory,
      startCandidate: async () => assert.fail('candidate started with an escaping link'),
      stopCandidate: async () => assert.fail('candidate never started'),
    }),
    /escaping symlink in home/,
  );
});

test('incomplete restoration copy cannot launch the previous host or clear recovery guard', async (t) => {
  const { directory, writeData, readData } = promotionFixture(t);
  await assert.rejects(
    runPromotion(
      {
        directory,
        startCandidate: async () => {
          writeData('candidate');
          throw new Error('candidate unhealthy');
        },
        stopCandidate: async () => {},
        restartPrevious: async () =>
          assert.fail('previous host started after partial restore copy'),
      },
      {
        copy(source, destination, options) {
          if (source.includes('before-promotion-') && source.endsWith('/home'))
            throw new Error('recovery copy interrupted');
          cpSync(source, destination, options);
        },
      },
    ),
    /Promotion recovery required/,
  );
  const marker = JSON.parse(readFileSync(join(directory, 'promotion-recovery.json')));
  assert.deepEqual(readData(marker.backup), ['prior-profile', 'prior-home']);
  assert.deepEqual(readData(), ['candidate-profile', 'candidate-home']);
  assert.ok(existsSync(join(marker.staging, 'profile/database')));
  assert.ok(!existsSync(join(marker.staging, 'home/state')));
  await assert.rejects(
    runPromotion({
      directory,
      startCandidate: async () => assert.fail('new candidate started with recovery pending'),
      stopCandidate: async () => {},
    }),
    /Promotion recovery is already pending/,
  );
});

test('sealed prepared overlay permits only additive exported files and replaces manifest hardlinks', (t) => {
  const { root, source, modules, targets } = fixture(t);
  const published = join(root, 'published-package.json');
  writeFileSync(published, JSON.stringify(manifest));
  for (const target of targets) {
    rmSync(join(target, 'package.json'));
    linkSync(published, join(target, 'package.json'));
  }
  const proposed = {
    ...manifest,
    exports: {
      ...manifest.exports,
      './pure': { types: './dist/pure.d.ts', import: './dist/pure.js', default: './dist/pure.js' },
    },
  };
  writeFileSync(join(source, 'package.json'), JSON.stringify(proposed));
  writeFileSync(join(source, 'dist/pure.js'), 'export const pure = true;');
  writeFileSync(join(source, 'dist/pure.d.ts'), 'export declare const pure: boolean;');
  const artifacts = Object.fromEntries(
    ['package.json', 'dist/pure.js', 'dist/pure.d.ts'].map((file) => [
      `packages/core/${file}`,
      createHash('sha256')
        .update(readFileSync(join(source, file)))
        .digest('hex'),
    ]),
  );
  assert.throws(
    () => applyOverlay(modules, join(root, 'source'), ['core'], version),
    /changes published exports/,
  );
  applyOverlay(modules, join(root, 'source'), ['core'], version, artifacts);
  for (const target of targets) {
    assert.deepEqual(JSON.parse(readFileSync(join(target, 'package.json'))), proposed);
    assert.equal(readFileSync(join(target, 'dist/pure.js'), 'utf8'), 'export const pure = true;');
  }
  assert.deepEqual(JSON.parse(readFileSync(published)), manifest);
});

test('sealed additive overlay rejects modified published exports or metadata and unsealed or escaping files', (t) => {
  const { root, source, modules } = fixture(t);
  writeFileSync(join(source, 'dist/pure.js'), 'export const pure = true;');
  const proposed = { ...manifest, exports: { ...manifest.exports, './pure': './dist/pure.js' } };
  function apply(value, files = ['package.json', 'dist/pure.js']) {
    writeFileSync(join(source, 'package.json'), JSON.stringify(value));
    const artifacts = Object.fromEntries(
      files.map((file) => [
        `packages/core/${file}`,
        createHash('sha256')
          .update(readFileSync(join(source, file)))
          .digest('hex'),
      ]),
    );
    return applyOverlay(modules, join(root, 'source'), ['core'], version, artifacts);
  }
  assert.throws(() => apply({ ...proposed, version: '0.79.9' }), /locked 0.79.8/);
  assert.throws(
    () => apply({ ...proposed, dependencies: { new: '*' } }),
    /changes published package metadata/,
  );
  assert.throws(
    () => apply({ ...proposed, scripts: { install: 'unsafe' } }),
    /changes published package metadata/,
  );
  assert.throws(
    () => apply({ ...proposed, exports: { ...proposed.exports, '.': './dist/pure.js' } }),
    /changes published exports/,
  );
  assert.throws(
    () => apply({ ...proposed, exports: { './pure': './dist/pure.js' } }),
    /changes published exports/,
  );
  assert.throws(
    () =>
      apply({ ...proposed, exports: { ...manifest.exports, './pure': './dist/../package.json' } }),
    /changes published exports/,
  );
  assert.throws(
    () => apply({ ...proposed, exports: { ...manifest.exports, './pure': './dist/missing.js' } }),
    /missing, escaping, or not sealed/,
  );
  assert.throws(() => apply(proposed, ['package.json']), /missing, escaping, or not sealed/);
  assert.throws(() => apply(proposed, ['dist/pure.js']), /missing, escaping, or not sealed/);
  rmSync(join(source, 'dist/pure.js'));
  symlinkSync('../package.json', join(source, 'dist/pure.js'));
  assert.throws(() => apply(proposed), /missing, escaping, or not sealed/);
});

const launchBuild = {
  qaRevision: 'a'.repeat(40),
  qaVersion: '0.2.0',
  qaFingerprint: 'f'.repeat(64),
};

function baselineEnvironment() {
  // The environment the runner gave every host before desktop mode existed.
  const root = instanceRoot(process.env.TRICIA_DEV_INSTANCE ?? '');
  const home = join(root, 'home');
  const inherited = {};
  for (const key of ['PATH', 'TMPDIR', 'LANG', 'LC_ALL', 'TZ']) {
    if (process.env[key]) inherited[key] = process.env[key];
  }
  return {
    ...inherited,
    HOME: home,
    XDG_STATE_HOME: join(home, 'state'),
    XDG_DATA_HOME: join(home, 'data'),
    XDG_CONFIG_HOME: join(home, 'config'),
    XDG_CACHE_HOME: join(home, 'cache'),
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: '4801',
    ORIGIN: 'http://127.0.0.1:4801',
    SMRT_APP_ID: 'tricia',
    SMRT_PROCESS_INSTANCE: '--tricia-dev-marker',
    SMRT_QA_REVISION: 'a'.repeat(40),
    SMRT_QA_VERSION: '0.2.0',
    SMRT_QA_BUILD_FINGERPRINT: 'f'.repeat(64),
    SMRT_DATA_DIR: join(root, 'profile/runtime'),
    SMRT_DESKTOP_KEYCHAIN: '0',
    SMRT_DESKTOP_OWNER_LINK_SECRET: 'secret',
    SMRT_APP_SHELL_NAME: 'Tricia',
    SMRT_APP_SHELL_THEME: 'native',
    SMRT_APP_SHELL_ACCENT: '#1a1a1a',
    SMRT_APP_SHELL_ACCENT_DARK: '#e6e6e6',
    SMRT_APP_SHELL_MANUAL_DIR: 'help',
  };
}

test('without --desktop the host environment and parsed options are unchanged', () => {
  assert.ok(instanceRoot('').startsWith(join(homedir(), '.local/state/tricia-dev/')));
  const expected = baselineEnvironment();
  assert.deepEqual(launchEnvironment(4801, 'secret', launchBuild, '--tricia-dev-marker'), expected);
  assert.deepEqual(
    launchEnvironment(4801, 'secret', launchBuild, '--tricia-dev-marker', { desktopMode: false }),
    expected,
  );
  assert.deepEqual(parseArgs(['start', '--port', '4801'], 'desk'), {
    action: 'start',
    overlay: undefined,
    names: [],
    port: 4801,
    prepared: undefined,
    preview: false,
    fromInstance: undefined,
  });
});

test('desktop mode is refused for the default owner instance without a second explicit flag', () => {
  assert.throws(() => parseArgs(['start', '--desktop'], ''), /default owner instance/);
  assert.throws(() => parseArgs(['refresh', '--desktop'], ''), /default owner instance/);
  assert.equal(parseArgs(['start', '--desktop', '--allow-default-instance'], '').desktopMode, true);
  assert.throws(() => parseArgs(['start', '--allow-default-instance'], 'desk'), /only applies/);
  for (const action of ['stop', 'status', 'open', 'promote', 'access', 'seal-overlay']) {
    assert.throws(() => parseArgs([action, '--desktop'], 'desk'), /requires start or refresh/);
  }
  assert.equal(parseArgs(['start', '--desktop', '--port', '4801'], 'desk').desktopMode, true);
});

test('desktop mode on a named instance changes only the wrapper keychain signal', () => {
  const desktop = launchEnvironment(4801, 'secret', launchBuild, '--tricia-dev-marker', {
    desktopMode: true,
  });
  assert.deepEqual(desktop, { ...baselineEnvironment(), SMRT_DESKTOP_KEYCHAIN: '1' });
  // The same inputs app-shell's privilegedDesktopOrigin() and the product registration read.
  assert.equal(desktop.HOST, '127.0.0.1');
  assert.equal(desktop.ORIGIN, `http://127.0.0.1:${desktop.PORT}`);
  assert.ok(desktop.SMRT_DESKTOP_OWNER_LINK_SECRET);
  assert.ok(desktop.SMRT_DATA_DIR.startsWith('/'));
});

test('desktop mode requires existing file key custody so the OS keychain is never used', (t) => {
  const profile = mkdtempSync(join(tmpdir(), 'tricia-dev-custody-'));
  t.after(() => rmSync(profile, { recursive: true, force: true }));
  const item = (directory) => {
    mkdirSync(join(profile, directory), { recursive: true });
    writeFileSync(join(profile, directory, 'item'), 'x');
  };
  assert.throws(
    () => assertFileKeyCustody(profile),
    /OS keychain is never used.*`access`.*`approve-access <code>`.*open the app once.*`stop`.*`start --desktop`/s,
  );
  writeFileSync(join(profile, '.runtime-profile-v1.json'), '{}');
  mkdirSync(join(profile, 'runtime'));
  writeFileSync(join(profile, 'runtime/.marker'), 'x');
  assert.throws(() => assertFileKeyCustody(profile), /OS keychain is never used/);
  rmSync(join(profile, 'runtime'), { recursive: true });
  item('cookbook-runtime');
  mkdirSync(join(profile, '.smrt-keys-cookbook-runtime'));
  writeFileSync(join(profile, '.smrt-keys-cookbook-runtime/.pending'), 'x');
  assert.throws(() => assertFileKeyCustody(profile), /OS keychain is never used/);
  item('.smrt-keys-cookbook-runtime');
  assertFileKeyCustody(profile);
  mkdirSync(join(profile, '.smrt-sealed-keys-runtime'));
  writeFileSync(join(profile, '.smrt-sealed-keys-runtime/.pending'), 'x');
  assert.throws(() => assertFileKeyCustody(profile), /OS keychain is never used/);
  rmSync(join(profile, '.smrt-sealed-keys-runtime'), { recursive: true });
  item('runtime');
  assert.throws(() => assertFileKeyCustody(profile), /OS keychain is never used/);
  item('.smrt-keys-runtime');
  assertFileKeyCustody(profile);
});

test('status reports desktop mode and stored builds never carry it to another launch', () => {
  const build = { desktop: '/tmp/build/apps/desktop', commit: 'c'.repeat(40) };
  const server = { ...build, pid: 42, port: 4801, desktopMode: true };
  const options = { data: '/data', log: '/log' };
  assert.deepEqual(statusLines({ server, running: true, healthy: true, ...options }), [
    'PID 42 http://127.0.0.1:4801 (healthy)',
    'Mode: desktop (wrapper-equivalent sidecar environment, SMRT_DESKTOP_KEYCHAIN=1; browser only, not the native window)',
    `Build: ${'c'.repeat(40)}, published SMRT packages`,
    'Data: /data',
    'Private log: /log',
  ]);
  const { desktopMode, ...ordinary } = server;
  assert.equal(desktopMode, true);
  assert.deepEqual(statusLines({ server: ordinary, running: true, healthy: false, ...options }), [
    'PID 42 http://127.0.0.1:4801 (unhealthy)',
    `Build: ${'c'.repeat(40)}, published SMRT packages`,
    'Data: /data',
    'Private log: /log',
  ]);
  assert.deepEqual(
    statusLines({ server, running: false, current: { ...build, desktopMode: true }, ...options }),
    [
      'Stopped',
      `Build: ${'c'.repeat(40)}, published SMRT packages`,
      'Data: /data',
      'Private log: /log',
    ],
  );
  assert.deepEqual(withoutLaunchMode({ ...build, desktopMode: true }), build);
  assert.equal(withoutLaunchMode(build).desktop, build.desktop);
});

test('desktop mode refuses an unsuitable profile before building anything', (t) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'tricia-dev-home-')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  let failure;
  try {
    execFileSync(
      process.execPath,
      [join(import.meta.dirname, '../dev.mjs'), 'start', '--desktop'],
      {
        env: { PATH: process.env.PATH, HOME: home, TRICIA_DEV_INSTANCE: 'desk' },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
  } catch (error) {
    failure = error;
  }
  assert.match(failure?.stderr ?? '', /OS keychain is never used/);
  const [state] = readdirSync(join(home, '.local/state/tricia-dev'));
  assert.match(state, /-desk$/);
  const root = join(home, '.local/state/tricia-dev', state);
  assert.deepEqual(readdirSync(join(root, 'builds')), []);
  assert.equal(existsSync(join(root, 'operation')), false);
  assert.equal(existsSync(join(root, 'server.json')), false);
});

function bridgeFixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tricia-dev-bridge-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const desktop = join(root, 'candidate/apps/desktop');
  const native = join(desktop, 'node_modules/@happyvertical/smrt-desktop/wrapper/native');
  mkdirSync(native, { recursive: true });
  writeFileSync(join(desktop, 'smrt-desktop.json'), '{"appleFoundationModels":true}');
  const source = join(native, 'apple-foundation-models.swift');
  writeFileSync(source, 'first source');
  const calls = [];
  const execute = (command, args, { cwd }) => {
    calls.push([command, args]);
    if (command !== '/usr/bin/xcrun') return '';
    const input = readFileSync(join(cwd, 'native/apple-foundation-models.swift'), 'utf8');
    writeFileSync(join(cwd, args.at(-1)), `compiled ${input}`);
    return '';
  };
  const directory = join(root, 'apple-bridge');
  const options = { desktop, directory, platform: 'darwin', arch: 'arm64', execute };
  const compiles = () => calls.filter(([command]) => command === '/usr/bin/xcrun').length;
  return { root, desktop, source, directory, options, calls, compiles };
}

test('the Mac AI helper compiles from the build with the packaged flags and only when changed', (t) => {
  const { source, directory, options, calls, compiles } = bridgeFixture(t);
  const first = buildAppleBridge(options);
  assert.deepEqual(calls, [
    ['/usr/bin/xcode-select', ['-p']],
    ['/usr/bin/xcrun', appleBridgeArguments],
  ]);
  assert.equal(readFileSync(first.executable, 'utf8'), 'compiled first source');
  assert.equal(first.sha256, createHash('sha256').update('compiled first source').digest('hex'));
  assert.deepEqual(readdirSync(directory), ['current']);
  assert.deepEqual(buildAppleBridge(options), first);
  assert.equal(compiles(), 1);

  writeFileSync(source, 'second source');
  const second = buildAppleBridge(options);
  assert.equal(compiles(), 2);
  assert.equal(readFileSync(second.executable, 'utf8'), 'compiled second source');
  assert.notEqual(second.sourceSha256, first.sourceSha256);
});

test('an altered or replaced Mac AI helper is refused at launch and rebuilt', (t) => {
  const { root, options, compiles } = bridgeFixture(t);
  const bridge = buildAppleBridge(options);
  verifyAppleBridge(bridge);
  chmodSync(bridge.executable, 0o700);
  writeFileSync(bridge.executable, 'altered');
  assert.throws(() => verifyAppleBridge(bridge), /not the one that was built/);
  assert.deepEqual(buildAppleBridge(options), bridge);
  assert.equal(compiles(), 2);
  const elsewhere = join(root, 'elsewhere');
  cpSync(bridge.executable, elsewhere);
  rmSync(bridge.executable);
  symlinkSync(elsewhere, bridge.executable);
  assert.throws(() => verifyAppleBridge(bridge), /not the one that was built/);
  assert.deepEqual(buildAppleBridge(options), bridge);
  assert.equal(compiles(), 3);
});

test('without a usable Mac AI helper the runner says so in one line and builds nothing', (t) => {
  const { root, desktop, source, directory, options, calls } = bridgeFixture(t);
  const log = join(root, 'server.log');
  const attempt = (changes) => {
    const lines = [];
    const report = (line) => lines.push(line);
    assert.equal(optionalAppleBridge({ ...options, ...changes }, { log, report }), undefined);
    assert.equal(lines.length, 1);
    assert.doesNotMatch(lines[0], /\n/);
    return lines[0];
  };
  assert.match(attempt({ platform: 'linux' }), /not offered: it needs an Apple silicon Mac\.$/);
  assert.match(attempt({ arch: 'x64' }), /Apple silicon/);
  assert.equal(existsSync(directory), false);
  const failing = (failed) => (command) => {
    calls.push([command]);
    if (command === failed)
      throw Object.assign(new Error('exit 1'), { stderr: 'error: one\nerror: two' });
  };
  calls.length = 0;
  assert.match(attempt({ execute: failing('/usr/bin/xcode-select') }), /no Swift toolchain/);
  assert.deepEqual(calls, [['/usr/bin/xcode-select']]);
  assert.match(attempt({ execute: failing('/usr/bin/xcrun') }), /did not compile. See the private/);
  assert.match(readFileSync(log, 'utf8'), /error: one\nerror: two/);
  assert.match(attempt({ execute: () => '' }), /did not compile/);
  assert.deepEqual(readdirSync(directory), []);
  const outside = join(root, 'outside.swift');
  writeFileSync(outside, 'outside source');
  rmSync(source);
  symlinkSync(outside, source);
  assert.match(attempt({}), /outside this build/);
  writeFileSync(join(desktop, 'smrt-desktop.json'), '{}');
  assert.match(attempt({}), /does not enable it/);
});

test('only a desktop launch receives the Mac AI helper, and stored builds never keep it', () => {
  const appleBridge = { executable: '/state/apple-bridge/current/helper', sha256: 'd'.repeat(64) };
  const environment = (desktopMode) =>
    launchEnvironment(4801, 'secret', launchBuild, '--tricia-dev-marker', {
      desktopMode,
      appleBridge,
    });
  assert.deepEqual(environment(false), baselineEnvironment());
  assert.deepEqual(environment(true), {
    ...baselineEnvironment(),
    SMRT_DESKTOP_KEYCHAIN: '1',
    SMRT_DESKTOP_APPLE_BRIDGE: appleBridge.executable,
  });
  const build = { desktop: '/tmp/build/apps/desktop', commit: 'c'.repeat(40) };
  assert.deepEqual(withoutLaunchMode({ ...build, desktopMode: true, appleBridge }), build);
  const server = { ...build, pid: 42, port: 4801, desktopMode: true, appleBridge };
  assert.ok(
    statusLines({ server, running: true, healthy: true }).includes(
      `Mac built-in AI helper: ${appleBridge.sha256}`,
    ),
  );
});

test('the Mac AI helper flags match the installed macOS target and desktop builder', () => {
  // The CLI owns the platform dependencies, as in desktop-consumer-build.yml.
  const fromCli = createRequire(
    realpathSync(join(import.meta.dirname, '../node_modules/@happyvertical/smrt-cli/package.json')),
  );
  const mac = dirname(fromCli.resolve('@happyvertical/smrt-macos'));
  const installer = readFileSync(join(mac, 'installers.js'), 'utf8');
  const call = installer.match(/command: ["']xcrun["'],\s*args: \[([^\]]+)\]/)?.[1] ?? '';
  const packaged = [...call.matchAll(/["']([^"']+)["']/g)].map(([, argument]) => argument);
  const builder = readFileSync(
    new URL(import.meta.resolve('@happyvertical/smrt-desktop/builder')),
    'utf8',
  );
  assert.match(builder, /\.\.\.appleFoundationModels\.args,\s*["']-o["']/);
  assert.deepEqual([...packaged, '-o'], appleBridgeArguments.slice(0, -1));
});
