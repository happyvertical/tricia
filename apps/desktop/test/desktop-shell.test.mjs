import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { initializeLocalApplicationRuntime } from '@happyvertical/smrt-app-runtime';
import { desktopShells } from '../src/desktop-shell.js';
import { selectTriciaProfile } from '../src/profile.js';

test('every desktop workflow target can run the standalone Tricia shell', () => {
  const workflow = readFileSync(
    new URL('../../../.github/workflows/desktop.yml', import.meta.url),
    'utf8',
  );
  const selection = workflow.match(/^ +targets: \$\{\{ .+ && '([^']+)' \|\| '([^']+)' \}\}$/m);
  assert.ok(selection, 'desktop workflow must declare release and verification target lists');
  const [, releaseTargets, verificationTargets] = selection;
  const targets = new Set([...releaseTargets.split(','), ...verificationTargets.split(',')]);
  const shells = desktopShells();
  for (const target of targets) {
    assert.deepEqual(
      shells.get(target.trim()),
      {
        packagedUI: true,
        hostedUI: false,
        local: true,
        cloud: false,
        paired: false,
        offline: false,
      },
      target,
    );
  }
});

test('a reopened builder owner has the same local connection on each desktop host', async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tricia-shell-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sourceRoot = join(root, 'app');
  mkdirSync(sourceRoot);
  const appId = 'tricia-shell-test';
  const installation = { appId, sourceRoot, dataDirectory: join(root, 'runtime') };
  const open = async () => {
    const { profile, dataDirectory } = await selectTriciaProfile(installation);
    assert.equal(profile, 'builder');
    const { runtime } = await initializeLocalApplicationRuntime({
      ...installation,
      dataDirectory,
      createSchema: true,
    });
    return runtime;
  };
  const first = await open();
  let owner;
  let connection;
  const read = async (os, runtime, sessionToken) => {
    const { readDesktopConnection } = await import(`@happyvertical/smrt-${os}/host`);
    return readDesktopConnection({ appId, sourceRoot, runtime, sessionToken, contract: 'v1' });
  };
  try {
    owner = await first.signInOwner({ name: 'Test owner' });
    const admission = await read('macos', first, owner.sessionToken);
    connection = admission.connection;
    assert.equal(connection.target, 'local');
    assert.equal(connection.principal, owner.userId);
    assert.equal(connection.tenant, owner.tenantId);
    assert.ok(!JSON.stringify(admission).includes(owner.sessionToken));
    assert.ok(!JSON.stringify(admission).includes(root));
  } finally {
    await first.db.close();
  }
  const reopened = await open();
  try {
    for (const os of ['linux', 'macos', 'windows']) {
      const current = await read(os, reopened, owner.sessionToken);
      assert.deepEqual(current.connection, connection);
      assert.equal(await read(os, reopened, 'invalid-session'), undefined);
    }
  } finally {
    await reopened.db.close();
  }
});
