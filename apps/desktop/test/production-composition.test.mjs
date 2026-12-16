import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { assembleBuildProof } from '../production-proof/assemble.mjs';

function inputs(t) {
  const root = mkdtempSync(join(tmpdir(), 'tricia-composition-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const desktop = join(root, 'desktop');
  const cookbook = join(root, 'cookbook');
  const output = join(root, 'candidate');
  const files = {
    'desktop/build/index.js': 'legacy',
    'desktop/build/licenses/LICENSE': 'license',
    'cookbook/build/handler.js': 'handler',
    'cookbook/build/client/_app/entry.js': 'client',
    'cookbook/build/server/index.js': 'server',
    'cookbook/smrt.cookbook.json': '{"version":1}',
    'cookbook/node_modules/unneeded/index.js': 'only the desktop bundler installs dependencies',
  };
  for (const [file, content] of Object.entries(files)) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return { desktop, cookbook, output };
}

test('stage keeps both compiled hosts, adapter assets, and the root cookbook document', (t) => {
  const paths = inputs(t);
  assembleBuildProof(paths);
  const files = {
    'build/index.js': 'legacy',
    'build/licenses/LICENSE': 'license',
    'build/cookbook/handler.js': 'handler',
    'build/cookbook/client/_app/entry.js': 'client',
    'build/cookbook/server/index.js': 'server',
    'smrt.cookbook.json': '{"version":1}',
  };
  for (const [file, content] of Object.entries(files)) {
    assert.equal(readFileSync(join(paths.output, file), 'utf8'), content);
  }
  for (const file of ['package.json', 'smrt-desktop.json', 'node_modules']) {
    assert.equal(existsSync(join(paths.output, file)), false);
  }
  assert.equal(existsSync(join(paths.desktop, 'build/cookbook')), false);
});

test('a complete stage cannot overwrite an existing path or sit inside a source project', (t) => {
  const paths = inputs(t);
  const nested = join(paths.desktop, 'candidate');
  assert.throws(() => assembleBuildProof({ ...paths, output: nested }), /outside both/);
  assert.equal(existsSync(nested), false);
  assembleBuildProof(paths);
  assert.throws(() => assembleBuildProof(paths), { code: 'EEXIST' });
  assert.equal(readFileSync(join(paths.output, 'build/index.js'), 'utf8'), 'legacy');
});

test('missing adapter layout, linked entries, and legacy namespace collisions fail before staging', (t) => {
  const paths = inputs(t);
  const adapterServer = join(paths.cookbook, 'build/server');
  rmSync(adapterServer, { recursive: true });
  assert.throws(() => assembleBuildProof(paths), { code: 'ENOENT' });
  mkdirSync(adapterServer);
  const linked = join(adapterServer, 'linked.js');
  symlinkSync(join(paths.desktop, 'build/index.js'), linked);
  assert.throws(() => assembleBuildProof(paths), /Unexpected build entry/);
  rmSync(linked);
  mkdirSync(join(paths.desktop, 'build/cookbook'));
  assert.throws(() => assembleBuildProof(paths), /already occupies build\/cookbook/);
  assert.equal(existsSync(paths.output), false);
});
