import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { notebook } from '../apps/capture/notebook.js';
import { checkHostedShell } from './build-android-cloud.mjs';
import { notebookId, prepareCapture } from './build-android-combined.mjs';

const cloud = {
  home: 'https://tricia.example.com/',
  signIn: 'https://tricia.example.com/start',
  authorization: 'https://id.example.com/authorize',
  callback: 'https://tricia.example.com/return',
};

function scratch(t) {
  const folder = mkdtempSync(join(tmpdir(), 'tricia-capture-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

test('combined requires the packaged client and hosted browser with no server or pairing', () => {
  const offer = {
    packagedUI: true,
    hostedUI: true,
    offline: true,
    local: false,
    paired: false,
    cloud: true,
  };
  checkHostedShell(offer, true);
  assert.throws(() => checkHostedShell(offer));
  for (const key of Object.keys(offer)) {
    assert.throws(() => checkHostedShell({ ...offer, [key]: !offer[key] }, true), key);
  }
});

test('the offline client packages only local resources and a destination identifier', async (t) => {
  const dir = join(scratch(t), 'client');
  await prepareCapture(dir, cloud);
  assert.deepEqual(readdirSync(dir).sort(), [
    'capture.css',
    'capture.js',
    'index.html',
    'tricia.svg',
  ]);
  const source = readFileSync(join(dir, 'capture.js'), 'utf8');
  assert.ok(source.includes(notebookId(cloud)));
  for (const url of Object.values(cloud)) assert.ok(!source.includes(url));
  const document = readFileSync(join(dir, 'index.html'), 'utf8');
  assert.match(document, /connect-src 'self'/);
  assert.doesNotMatch(document, /https?:|<iframe|<form/);
});

test('the combined CLI rejects release flags, HTTP callbacks and injected capabilities', (t) => {
  const file = join(scratch(t), 'cloud.json');
  const run = (...args) =>
    spawnSync(
      process.execPath,
      [join(import.meta.dirname, 'build-android-combined.mjs'), file, ...args],
      { encoding: 'utf8' },
    );
  assert.match(run('--release').stderr, /Usage: pnpm build:android:combined/);
  for (const input of [
    { ...cloud, callback: 'http://tricia.example.com/return' },
    { ...cloud, client: 'outside' },
  ]) {
    writeFileSync(file, JSON.stringify(input));
    const result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /cloud/i);
    assert.doesNotMatch(result.stderr, /building the app/);
  }
});

function storage() {
  const values = new Map();
  return {
    get length() {
      return values.size;
    },
    key: (i) => [...values.keys()][i],
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

test('notes and photo handles survive restart and stay scoped to their original destination', () => {
  const local = storage();
  const book = notebook(local, notebookId(cloud));
  const first = book.save({ id: 'first', text: 'One', photo: 'file-id' });
  const later = book.save({ id: 'second', text: 'Two', photo: null });
  const edited = book.save({ ...first, text: 'Edited' });
  const again = notebook(local, notebookId({ lifetimeSeconds: 300, ...cloud }));
  assert.equal(again.list().length, 2);
  assert.deepEqual(
    again.list().find((item) => item.id === first.id),
    edited,
  );
  for (const key of Object.keys(cloud)) {
    const other = notebook(local, notebookId({ ...cloud, [key]: `${cloud[key]}different` }));
    assert.deepEqual(other.list(), []);
  }
  again.remove(later);
  assert.deepEqual(book.list(), [edited]);
  local.setItem = () => {
    throw new Error('Full');
  };
  assert.throws(() => book.save({ ...edited, text: 'Not saved' }), /Full/);
  assert.deepEqual(again.list(), [edited]);
});
