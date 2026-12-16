import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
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

function manifestFixture(t, packages) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'tricia-manifests-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dependencies = {};
  for (const [name, { exports, files }] of Object.entries(packages)) {
    const fullName = `@happyvertical/smrt-${name}`;
    const directory = join(root, 'node_modules', fullName);
    dependencies[fullName] = '1.0.0';
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, 'package.json'), JSON.stringify({ name: fullName, exports }));
    for (const [relativePath, contents] of Object.entries(files)) {
      const file = join(directory, relativePath);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, contents);
    }
  }
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies }));
  const resolver = new URL('../src/build-config.js', import.meta.url).href;
  const probe = join(root, 'probe.mjs');
  writeFileSync(
    probe,
    `import { resolveCookbookManifests } from ${JSON.stringify(resolver)};
console.log(JSON.stringify(resolveCookbookManifests(${JSON.stringify(root)}, import.meta.resolve)));
`,
  );
  const result = spawnSync(process.execPath, [probe], { encoding: 'utf8' });
  return { root, result };
}

test('native build uses public package-root and nested manifest exports', (t) => {
  const { root, result } = manifestFixture(t, {
    root: {
      exports: { './manifest.json': './manifest.json' },
      files: { 'manifest.json': '{}' },
    },
    nested: {
      exports: {
        './manifest.json': { import: './dist/lib/manifest.json', default: './dist/manifest.json' },
      },
      files: { 'dist/lib/manifest.json': '{}', 'dist/manifest.json': '{}' },
    },
    internal: { files: { 'dist/manifest.json': '{}' } },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [
    join(root, 'node_modules/@happyvertical/smrt-root/manifest.json'),
    join(root, 'node_modules/@happyvertical/smrt-nested/dist/lib/manifest.json'),
  ]);
});

test('native build rejects an unavailable declared export even with an internal manifest', (t) => {
  const { result } = manifestFixture(t, {
    broken: {
      exports: { './manifest.json': './dist/lib/manifest.json' },
      files: { 'dist/manifest.json': '{}' },
    },
  });
  assert.notEqual(result.status, 0);
  assert.match(
    result.stderr,
    /The locked SMRT package @happyvertical\/smrt-broken has an unavailable \.\/manifest\.json export/,
  );
});

test('native build does not execute a manifest export targeting JavaScript', (t) => {
  const { result } = manifestFixture(t, {
    executable: {
      exports: { './manifest.json': './dist/manifest.js' },
      files: { 'dist/manifest.js': 'throw new Error("manifest code evaluated");' },
    },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /smrt-executable has an unavailable .\/manifest.json export/);
  assert.doesNotMatch(result.stderr, /manifest code evaluated/);
});

test('native build accepts the locked mobile contract published manifest without an export', (t) => {
  const { root, result } = manifestFixture(t, {
    'mobile-contract': {
      files: {
        'dist/manifest.json': JSON.stringify({
          moduleType: 'smrt',
          packageName: '@happyvertical/smrt-mobile-contract',
          packageVersion: '1.0.0',
          objects: {},
        }),
      },
    },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [
    join(root, 'node_modules/@happyvertical/smrt-mobile-contract/dist/manifest.json'),
  ]);
});

test('native build rejects a mobile contract manifest from a different version', (t) => {
  const { result } = manifestFixture(t, {
    'mobile-contract': {
      files: {
        'dist/manifest.json': JSON.stringify({
          moduleType: 'smrt',
          packageName: '@happyvertical/smrt-mobile-contract',
          packageVersion: '1.0.1',
          objects: {},
        }),
      },
    },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /mobile-contract has an unavailable published dist\/manifest\.json/);
});
