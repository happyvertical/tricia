import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { selectTriciaProfile } from '../src/profile.js';

function profiles(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tricia-profiles-')));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const appId = 'tricia-profile-test';
  const dataDirectory = join(root, 'runtime');
  const cookbook = join(root, 'cookbook-runtime');
  const marker = join(root, '.runtime-profile-v1.json');
  function record(profile) {
    const contents = `${JSON.stringify({
      version: 1,
      appId,
      legacyName: 'runtime',
      newName: 'cookbook-runtime',
      profile,
    })}\n`;
    writeFileSync(marker, contents, { mode: 0o600 });
    return contents;
  }
  return {
    select: () => selectTriciaProfile({ appId, sourceRoot: import.meta.dirname, dataDirectory }),
    record,
    dataDirectory,
    cookbook,
    marker,
  };
}

test('a fresh install uses the builder and creates no Cookbook profile record', async (t) => {
  const { select, dataDirectory, marker } = profiles(t);
  assert.deepEqual(await select(), { profile: 'builder', dataDirectory });
  assert.throws(() => readFileSync(marker), { code: 'ENOENT' });
});

test('an original App Shell profile uses its original data directory', async (t) => {
  const { select, dataDirectory } = profiles(t);
  mkdirSync(dataDirectory, { mode: 0o700 });
  const data = join(dataDirectory, 'shell.db');
  writeFileSync(data, 'existing application data');
  assert.deepEqual(await select(), { profile: 'builder', dataDirectory });
  assert.equal(readFileSync(data, 'utf8'), 'existing application data');
});

test('honors the existing Cookbook selection and preserves the marker', async (t) => {
  const { select, record, cookbook, marker } = profiles(t);
  const original = record('new');
  assert.deepEqual(await select(), { profile: 'cookbook', dataDirectory: cookbook });
  assert.equal(readFileSync(marker, 'utf8'), original);
});

test('refuses a Cookbook directory with no profile record', async (t) => {
  const { select, cookbook, marker } = profiles(t);
  mkdirSync(cookbook, { mode: 0o700 });
  const data = join(cookbook, 'application.sqlite');
  writeFileSync(data, 'existing cookbook data');
  await assert.rejects(select, /Cookbook directory without its desktop profile record/);
  assert.equal(readFileSync(data, 'utf8'), 'existing cookbook data');
  assert.throws(() => readFileSync(marker), { code: 'ENOENT' });
});
