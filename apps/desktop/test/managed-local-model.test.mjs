import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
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

function fixture(t, moduleSource, native = true) {
  const root = mkdtempSync(join(tmpdir(), 'tricia-managed-model-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scoped = join(root, 'node_modules/@happyvertical');
  const desktop = join(scoped, native ? 'smrt-macos' : 'smrt-desktop');
  mkdirSync(desktop, { recursive: true });
  if (native) {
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
      exports: { [native ? './managed-inference' : './managed-local-model']: './model.js' },
    }),
  );
  if (moduleSource) writeFileSync(join(desktop, 'model.js'), moduleSource);
  copyFileSync(new URL('../src/managed-local-model.js', import.meta.url), join(root, 'host.js'));
  return (env, platform = 'darwin') =>
    spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
    import { registerManagedLocalModel } from './host.js';
    Object.defineProperty(process, 'platform', { value: ${JSON.stringify(platform)} });
    const control = await registerManagedLocalModel();
    console.log(control ? 'registered' : 'unavailable');
    await control?.stop();
  `,
      ],
      { cwd: root, env: { ...sidecarEnv, ...env }, encoding: 'utf8' },
    );
}

test('browser, incomplete and non-Mac wrappers publish only planned info without SDK transfer', (t) => {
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
    false,
  );
  for (const [env, platform] of [
    [{ SMRT_DESKTOP_KEYCHAIN: '0' }, 'darwin'],
    [{ SMRT_DESKTOP_OWNER_LINK_SECRET: '' }, 'darwin'],
    [{ SMRT_DATA_DIR: 'relative' }, 'darwin'],
    [sidecarEnv, 'linux'],
    [sidecarEnv, 'win32'],
  ]) {
    const result = run(env, platform);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.stdout.trim().split(/\r?\n/), ['plan only', 'unavailable']);
  }
});

test('a broken macOS installer fails startup instead of silently dropping model controls', (t) => {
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

test('the installed Mac control is shared by both profiles and registration leaves files alone', {
  skip: process.platform !== 'darwin',
}, (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tricia-mac-control-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const result = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
    import assert from 'node:assert/strict';
    import { registerManagedLocalModel } from './src/managed-local-model.js';
    import { desktopManagedLocalModel } from '@happyvertical/smrt-desktop/managed-local-model';
    const control = await registerManagedLocalModel();
    assert.ok(control);
    assert.equal(control, desktopManagedLocalModel());
    await control.stop();
  `,
    ],
    {
      cwd: new URL('../', import.meta.url),
      env: { ...sidecarEnv, HOME: root, SMRT_DATA_DIR: root },
      encoding: 'utf8',
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readdirSync(root), []);
});

// Enough of the shell, SMRT Desktop and inference to run the real legacy host in one process.
// Like SMRT's runtime, only one model runs at a time, and nothing else may start meanwhile.
function builderHost(t) {
  const root = mkdtempSync(join(tmpdir(), 'tricia-builder-host-'));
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
    'local-help': `export const installed = {};
      export const installLocalHelpProviders = (providers, options = {}) =>
        Object.assign(installed, { providers, options });`,
    embed: 'export const handler = () => {}; export const drain = async () => ({ code: 0 });',
  });
  stub('smrt-desktop', {
    'local-llama': `let active;
      export const QWEN4_MODEL_PACK = { target: { id: 'qwen4' }, revision: 'r1' };
      export const checkManagedLlamaRuntime = () => {};
      export const createOnDemandLlamaProvider = ({ modelId = 'qwen4' } = {}) => {
        const provider = {
          target: { id: modelId },
          status: async () => ({ target: { id: modelId }, readiness: { state: 'ready' } }),
          async complete() {
            if (active && active !== provider) throw new Error('Local inference is unavailable.');
            active = provider;
            return { text: 'answer from ' + modelId };
          },
          async stop() {
            if (active === provider) active = undefined;
          },
        };
        return provider;
      };`,
    'model-bank': 'export const createModelBank = () => {};',
  });
  stub('smrt-inference', {
    'local-apple': `export const createAppleFoundationModelsProvider = () =>
      ({ target: { id: 'apple' } });`,
  });
  writeFileSync(join(root, 'package.json'), '{"type":"module"}');
  copyFileSync(new URL('../src/builder-host.js', import.meta.url), join(root, 'builder-host.js'));
  return (control, body) => {
    writeFileSync(join(root, 'managed-local-model.js'), control);
    const result = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { installed } from '@happyvertical/smrt-app-shell/local-help';
        import { createBuilderHost } from './builder-host.js';
        import * as managed from './managed-local-model.js';
        const host = await createBuilderHost(
          () => import('@happyvertical/smrt-app-shell/local-help'),
          () => import('@happyvertical/smrt-app-shell/embed'),
        );
        ${body}`,
      ],
      { cwd: root, env: sidecarEnv, encoding: 'utf8' },
    );
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
}

test('Ask Help blocks Qwen4 only when this build has no managed model control', (t) => {
  const run = builderHost(t);
  const listed = `console.log(JSON.stringify([
    installed.providers.map(({ target }) => target.id), installed.options]));`;
  const register = (control) =>
    `export const registerManagedLocalModel = async () => (${control});`;
  const blocked = { blockedTargets: { qwen4: 'qualification-required' } };
  assert.deepEqual(run(register('null'), listed), [['apple', 'qwen4'], blocked]);
  assert.deepEqual(run(register('{}'), listed), [['apple', 'qwen4'], {}]);
});

test('Ask Help and the assistant take turns on the one local model', (t) => {
  const run = builderHost(t);
  // The control's own rule: moving to another model stops the one that is running.
  const control = `import { createOnDemandLlamaProvider } from '@happyvertical/smrt-desktop/local-llama';
    const models = new Map(['qwen4', 'larger'].map((modelId) =>
      [modelId, createOnDemandLlamaProvider({ modelId })]));
    let running;
    export const log = [];
    export const control = {
      async activate(id, revision) {
        log.push('check ' + id + ' ' + revision);
        return models.get(id).status();
      },
      async selected(id) {
        return {
          target: { id },
          async complete(input) {
            if (running && running !== id) await models.get(running).stop();
            running = id;
            return models.get(id).complete(input);
          },
        };
      },
      async stop() { log.push('stopped'); },
    };
    export const registerManagedLocalModel = async () => control;`;
  const body = (order) => `
    const help = installed.providers.find(({ target }) => target.id === 'qwen4');
    const ask = {
      help: async () => {
        const { readiness } = await help.status();
        return readiness.state + ': ' + (await help.complete({ prompt: 'q' })).text;
      },
      assistant: async (id) => (await (await managed.control.selected(id)).complete({})).text,
    };
    const answers = [];
    for (const [who, id] of ${JSON.stringify(order)}) answers.push(await ask[who](id));
    process.exit = () => console.log(JSON.stringify([answers, managed.log]));
    await host.shutdown('test', () => {});`;
  const help = 'ready: answer from qwen4';
  for (const id of ['qwen4', 'larger']) {
    const assistant = `answer from ${id}`;
    assert.deepEqual(run(control, body([['help'], ['assistant', id], ['help']])), [
      [help, assistant, help],
      ['check qwen4 r1', 'check qwen4 r1', 'stopped'],
    ]);
    assert.deepEqual(run(control, body([['assistant', id], ['help'], ['assistant', id]])), [
      [assistant, help, assistant],
      ['check qwen4 r1', 'stopped'],
    ]);
  }
});
