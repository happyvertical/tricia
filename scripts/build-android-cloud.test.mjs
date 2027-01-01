import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { checkHostedShell, cloudConfig } from './build-android-cloud.mjs';

const root = resolve(import.meta.dirname, '..');
const read = (file) => JSON.parse(readFileSync(join(root, file), 'utf8'));

test('the hosted Android build shares the desktop identity and SMRT version', () => {
  const cloud = { home: 'https://tricia.example.com/' };
  const config = cloudConfig(cloud);
  const standalone = read('apps/android/smrt-android.json');
  const product = read('apps/desktop/smrt-desktop.json');
  assert.equal(standalone.cloud, undefined);
  assert.equal(config.applicationId, product.bundleId);
  assert.equal(config.app, join(root, 'apps/desktop'));
  assert.equal(config.icon, resolve(root, 'apps/android', standalone.icon));
  assert.deepEqual(config.cloud, cloud);
  assert.deepEqual(Object.keys(config).sort(), [
    'app',
    'applicationId',
    'cloud',
    'icon',
    'iconBackground',
    'version',
  ]);
  assert.equal(
    read('package.json').devDependencies['@happyvertical/smrt-web'],
    read('apps/desktop/package.json').dependencies['@happyvertical/smrt-web'],
  );
  assert.equal(
    read('package.json').devDependencies['@happyvertical/smrt-android'],
    read('apps/desktop/package.json').dependencies['@happyvertical/smrt-desktop'],
  );
});

test('only the isolated hosted APK can pass the Android capability check', () => {
  const hosted = {
    packagedUI: false,
    hostedUI: true,
    local: false,
    cloud: true,
    paired: false,
    offline: false,
  };
  checkHostedShell(hosted);
  assert.throws(() => checkHostedShell({ ...hosted, cloud: false }));
  assert.throws(() => checkHostedShell({ hostedUI: true, cloud: true }));
  for (const extra of [{ packagedUI: true, offline: true }, { local: true }, { paired: true }]) {
    assert.throws(() => checkHostedShell({ ...hosted, ...extra }), /hosted-only/);
  }
});

function runBuild(...args) {
  return spawnSync(
    process.execPath,
    [join(import.meta.dirname, 'build-android-cloud.mjs'), ...args],
    { encoding: 'utf8' },
  );
}

test('the pinned Android host rejects an insecure callback before packaging', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'tricia-cloud-test-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, 'endpoints.json');
  writeFileSync(
    file,
    JSON.stringify({
      home: 'https://tricia.example.com/',
      signIn: 'https://tricia.example.com/auth/example/login',
      authorization: 'https://accounts.example.com/oidc/authorize',
      callback: 'http://tricia.example.com/auth/example/callback',
    }),
  );
  const result = runBuild(file);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cloud.callback.*HTTPS/);
});

test('the debug command accepts no release flags or additional build arguments', () => {
  for (const args of [[], ['--release'], ['cloud.json', '--release']]) {
    const run = runBuild(...args);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Usage: pnpm build:android:cloud/);
  }
});
