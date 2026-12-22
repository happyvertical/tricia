import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const sidecarEnv = {
  SMRT_DESKTOP_KEYCHAIN: '1',
  SMRT_DESKTOP_OWNER_LINK_SECRET: 'synthetic-test-signal',
  SMRT_DATA_DIR: tmpdir(),
};

function fixture(t, moduleSource, advertised = true, includeTransfer = true) {
  const root = mkdtempSync(join(tmpdir(), 'tricia-managed-model-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scoped = join(root, 'node_modules/@happyvertical');
  const desktop = join(scoped, 'smrt-desktop');
  mkdirSync(desktop, { recursive: true });
  if (includeTransfer) {
    symlinkSync(
      realpathSync(new URL('../node_modules/@happyvertical/files', import.meta.url)),
      join(scoped, 'files'),
      'junction',
    );
  }
  writeFileSync(join(root, 'package.json'), '{"type":"module"}');
  writeFileSync(
    join(desktop, 'package.json'),
    JSON.stringify({
      type: 'module',
      exports: advertised ? { './managed-local-model': './model.js' } : {},
    }),
  );
  if (moduleSource) writeFileSync(join(desktop, 'model.js'), moduleSource);
  copyFileSync(new URL('../src/managed-local-model.js', import.meta.url), join(root, 'host.js'));
  return (env) =>
    spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
    import { registerManagedLocalModel } from './host.js';
    const control = await registerManagedLocalModel();
    console.log(control ? 'registered' : 'unavailable');
    await control?.stop();
  `,
      ],
      { cwd: root, env: { ...sidecarEnv, ...env }, encoding: 'utf8' },
    );
}

test('browser and incomplete wrapper environments publish only planned info without SDK transfer', (t) => {
  const run = fixture(
    t,
    `
    import assert from 'node:assert/strict';
    export function registerDesktopManagedLocalModelPlan(plan) {
      assert.deepEqual(plan, { label: 'Qwen3.5-4B Q4_K_M', expectedBytes: 3413361504 });
      console.log('plan only');
    }
    export function registerPackagedDesktopManagedLocalModel() {
      throw new Error('native registration should not run');
    }
  `,
    true,
    false,
  );
  for (const env of [
    { SMRT_DESKTOP_KEYCHAIN: '0' },
    { SMRT_DESKTOP_OWNER_LINK_SECRET: '' },
    { SMRT_DATA_DIR: 'relative' },
  ]) {
    const result = run(env);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.stdout.trim().split(/\r?\n/), ['plan only', 'unavailable']);
  }
});

test('unsupported published Desktop export is optional but an advertised broken module is fatal', (t) => {
  const unadvertised = fixture(t, undefined, false)(sidecarEnv);
  assert.equal(unadvertised.status, 0, unadvertised.stderr);
  assert.equal(unadvertised.stdout.trim(), 'unavailable');
  for (const module of [undefined, "import 'unresolved-dependency'"]) {
    const unavailable = fixture(t, module)(sidecarEnv);
    assert.equal(unavailable.status, 1);
    assert.match(unavailable.stderr, /ERR_MODULE_NOT_FOUND/);
  }
});

test('native registration receives the real pinned SDK adapter and informational planned pack', (t) => {
  const run = fixture(
    t,
    `
    import assert from 'node:assert/strict';
    import { downloadVerifiedFile, VerifiedDownloadError } from '@happyvertical/files/download';
    export function registerDesktopManagedLocalModelPlan() {
      throw new Error('native wrapper should register through one factory');
    }
    export function registerPackagedDesktopManagedLocalModel(options) {
      assert.equal(options.downloadFile, downloadVerifiedFile);
      assert.equal(options.isDownloadIntegrityError(new VerifiedDownloadError('digest-mismatch', 'fixture')), true);
      assert.equal(options.isDownloadIntegrityError(new VerifiedDownloadError('size-mismatch', 'fixture')), true);
      assert.equal(options.isDownloadIntegrityError(new VerifiedDownloadError('network', 'fixture')), false);
      assert.deepEqual(options.planned, { label: 'Qwen3.5-4B Q4_K_M', expectedBytes: 3413361504 });
      return { stop: async () => console.log('stopped') };
    }
  `,
  );
  const result = run(sidecarEnv);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split(/\r?\n/), ['registered', 'stopped']);
});

test('Ask Help blocks Qwen4 only when this build has no managed model control', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tricia-legacy-host-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const stub = (name, exports) => {
    const directory = join(root, 'node_modules/@happyvertical', name);
    mkdirSync(directory, { recursive: true });
    const map = {};
    for (const [subpath, source] of Object.entries(exports)) {
      map[`./${subpath}`] = `./${subpath}.js`;
      writeFileSync(join(directory, `${subpath}.js`), source);
    }
    writeFileSync(
      join(directory, 'package.json'),
      JSON.stringify({ type: 'module', exports: map }),
    );
  };
  stub('smrt-app-shell', {
    'local-help': `export const installLocalHelpProviders = (providers, options = {}) =>
      console.log(JSON.stringify([providers.map(({ target }) => target.id), options]));`,
    embed: 'export const handler = () => {};',
  });
  stub('smrt-desktop', {
    'local-llama': `export const QWEN4_MODEL_PACK = {};
      export const checkManagedLlamaRuntime = () => {};
      export const createOnDemandLlamaProvider = () => ({ target: { id: 'qwen4' } });`,
    'model-bank': 'export const createModelBank = () => {};',
  });
  stub('smrt-inference', {
    'local-apple': `export const createAppleFoundationModelsProvider = () =>
      ({ target: { id: 'apple' } });`,
  });
  writeFileSync(join(root, 'package.json'), '{"type":"module"}');
  copyFileSync(new URL('../src/legacy-host.js', import.meta.url), join(root, 'legacy-host.js'));
  const installed = (control) => {
    writeFileSync(
      join(root, 'managed-local-model.js'),
      `export const registerManagedLocalModel = async () => (${control});`,
    );
    const result = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', "await (await import('./legacy-host.js')).createLegacyHost();"],
      { cwd: root, env: sidecarEnv, encoding: 'utf8' },
    );
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  const blocked = { blockedTargets: { qwen4: 'qualification-required' } };
  assert.deepEqual(installed('null'), [['apple', 'qwen4'], blocked]);
  assert.deepEqual(installed('{}'), [['apple', 'qwen4'], {}]);
});
