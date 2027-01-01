import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

async function freePort() {
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  socket.close();
  await once(socket, 'close');
  return port;
}

function launcher(bundle) {
  if (!bundle) {
    return {
      command: process.execPath,
      args: ['build/index.js'],
      cwd: fileURLToPath(new URL('../', import.meta.url)),
    };
  }
  const resources = join(bundle, 'resources');
  const manifest = JSON.parse(readFileSync(join(resources, 'sidecar-manifest.json'), 'utf8'));
  const binaries = readdirSync(join(bundle, 'binaries'));
  const executable = binaries.find((name) => name.startsWith('tricia-node-'));
  assert.ok(executable, 'Tricia sidecar executable missing from bundle');
  return {
    command: join(bundle, 'binaries', executable),
    args: manifest.args,
    cwd: manifest.workingDirectory === 'app' ? join(resources, 'app') : resources,
    env: manifest.env,
  };
}

// Optionally rehearse an in-place upgrade from an independently built prior checkout.
async function withSidecar(root, launch, stock, check) {
  const data = join(root, 'runtime');
  const start =
    launch === 0 && process.env.TRICIA_PREVIOUS_DESKTOP
      ? {
          command: process.execPath,
          args: ['build/index.js'],
          cwd: process.env.TRICIA_PREVIOUS_DESKTOP,
        }
      : launcher(process.env.TRICIA_TEST_BUNDLE);
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const launchSecret = randomBytes(32).toString('hex');
  const processLog = [];
  const sidecar = spawn(start.command, start.args, {
    cwd: start.cwd,
    stdio: ['ignore', 'ignore', 'pipe'],
    env: {
      PATH: process.env.PATH,
      HOME: root,
      USERPROFILE: root,
      XDG_STATE_HOME: join(root, 'state'),
      LOCALAPPDATA: join(root, 'localappdata'),
      APPDATA: join(root, 'appdata'),
      ...start.env,
      SMRT_APP_ID: 'tricia-builder-launch-test',
      SMRT_RUNTIME_PROFILE: 'local',
      SMRT_DATA_DIR: data,
      SMRT_DESKTOP_KEYCHAIN: '0',
      SMRT_DESKTOP_OWNER_LINK_SECRET: launchSecret,
      HOST: '127.0.0.1',
      ORIGIN: origin,
      PORT: String(port),
    },
  });
  sidecar.stderr.on('data', (chunk) => processLog.push(chunk));
  const closed = once(sidecar, 'close');
  const request = (path, options) =>
    fetch(new URL(path, origin), {
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
      ...options,
    });
  try {
    let health;
    const until = Date.now() + 30_000;
    while (sidecar.exitCode === null && Date.now() < until) {
      const response = await request('/api/_runtime/health', {
        signal: AbortSignal.timeout(1500),
      }).catch(() => undefined);
      if (response?.ok) {
        health = await response.json();
        break;
      }
      await delay(100);
    }
    assert.ok(
      health,
      Buffer.concat(processLog).toString('utf8').replaceAll(launchSecret, '[redacted]'),
    );
    if (stock) {
      const denied = await request('/api/cookbook/prebuilt');
      assert.ok([401, 403].includes(denied.status), String(denied.status));
    } else {
      assert.equal(
        health?.workerMode?.mode,
        'bundle',
        Buffer.concat(processLog).toString('utf8').replaceAll(launchSecret, '[redacted]'),
      );
      const signedOut = await request('/api/shell/describe');
      assert.equal(signedOut.status, 401);
    }
    const claim = await request(`/api/_runtime/owner-link?launch=${launchSecret}`);
    assert.equal(claim.status, 302);
    const cookie = claim.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    assert.ok(cookie);
    await check({ request, cookie, origin });
  } finally {
    sidecar.kill('SIGTERM');
    const timeout = setTimeout(() => sidecar.kill('SIGKILL'), 10_000);
    const [exitCode] = await closed;
    clearTimeout(timeout);
    assert.equal(exitCode, 0);
  }
}

test('the desktop builder applies owner-approved changes in its worker and reopens them', {
  timeout: 90_000,
  skip: process.platform === 'win32' && 'This probe checks graceful POSIX shutdown',
}, async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tricia-builder-launch-')));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const data = join(root, 'runtime');
  const folder = join(root, 'backup');
  const note = join(data, 'restore-probe.txt');
  let appliedVersion;
  let taskId;
  const records = '/api/shell/records/Task';
  for (let launch = 0; launch < 3; launch += 1) {
    await withSidecar(root, launch, false, async ({ request, cookie, origin }) => {
      const description = await request('/api/shell/describe', { headers: { cookie } });
      assert.equal(description.status, 200);
      const app = await description.json();
      const backup = async (method, path, body) => {
        const response = await request(`/api/shell/backup${path}`, {
          method,
          headers: { cookie, origin, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
        // Never put a recovery code into diagnostics.
        assert.equal(response.status, 200, `${method} backup${path} returned ${response.status}`);
        return response.json();
      };
      if (launch === 0) {
        assert.deepEqual(app.models, {});
        const post = (path, payload) =>
          request(path, {
            method: 'POST',
            headers: { cookie, 'content-type': 'application/json', origin },
            body: JSON.stringify(payload),
          });
        const staged = await post('/api/apps/defineModel', {
          name: 'Task',
          fields: { title: { type: 'text' } },
        });
        assert.equal(staged.status, 200, await staged.clone().text());
        assert.equal((await staged.json()).result.status, 'change_waiting');
        let reviewed;
        const checkDeadline = Date.now() + 15_000;
        while (Date.now() < checkDeadline) {
          const changes = await request('/api/shell/changes', { headers: { cookie } });
          assert.equal(changes.status, 200);
          reviewed = await changes.json();
          if (reviewed.canApply) break;
          await delay(150);
        }
        assert.equal(reviewed?.canApply, true, JSON.stringify(reviewed?.blockers));
        const { digest, generation } = reviewed;
        const declined = await post('/api/shell/changes/apply', { expect: 'stale', generation });
        assert.equal(declined.status, 409);
        const approved = await post('/api/shell/changes/apply', { expect: digest, generation });
        assert.equal(approved.status, 200, await approved.clone().text());
        const updated = await request('/api/shell/describe', { headers: { cookie } });
        const definition = await updated.json();
        assert.equal(definition.models.Task.fields.title.type, 'text');
        assert.notEqual(definition.version, app.version);
        appliedVersion = definition.version;
        const created = await post(records, { title: 'Keep this record' });
        assert.equal(created.status, 201);
        taskId = (await created.json()).id;
        assert.ok(taskId);
        writeFileSync(note, 'before', { mode: 0o600 });
        await backup('PUT', '', { target: 'folder', folder });
        const { code } = await backup('POST', '/code', {});
        await backup('PUT', '/code', { code });
        const deadline = Date.now() + 20000;
        while ((await backup('GET', '')).running && Date.now() < deadline) await delay(100);
        const found = await backup('POST', '/restore/find', { folder });
        assert.ok(found.sets[0]?.snapshots.length);
        writeFileSync(note, 'after');
      } else {
        assert.equal(app.models.Task.fields.title.type, 'text');
        assert.equal(app.version, appliedVersion);
        const row = await request(`${records}/${taskId}`, { headers: { cookie } });
        assert.equal(row.status, 200);
        assert.equal((await row.json()).title, 'Keep this record');
        if (launch === 1) {
          assert.equal(readFileSync(note, 'utf8'), 'after');
          const result = await backup('POST', '/restore', { source: 'folder', folder });
          assert.ok(result.restore.prepared);
        } else {
          assert.equal(readFileSync(note, 'utf8'), 'before');
        }
      }
      assert.equal(existsSync(join(data, 'user-app', 'app.db')), true);
      assert.equal(existsSync(join(root, 'cookbook-runtime')), false);
    });
  }
});

test('a selected Stock and orders profile keeps its owner, preferences and data root', {
  timeout: 120_000,
  skip: process.platform === 'win32' && 'This probe checks graceful POSIX shutdown',
}, async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tricia-stock-launch-')));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const marker = join(root, '.runtime-profile-v1.json');
  const record = `${JSON.stringify({
    version: 1,
    appId: 'tricia-builder-launch-test',
    legacyName: 'runtime',
    newName: 'cookbook-runtime',
    profile: 'new',
  })}\n`;
  writeFileSync(marker, record, { mode: 0o600 });
  let saved;
  let preview;
  for (let launch = 0; launch < 2; launch++) {
    await withSidecar(root, launch, true, async ({ request, cookie, origin }) => {
      const path = '/api/cookbook/prebuilt';
      const read = async () => {
        const response = await request(path, { headers: { cookie } });
        assert.equal(response.status, 200);
        return response.json();
      };
      const setPrebuilt = async (enabled, revision) => {
        const update = await request(path, {
          method: 'POST',
          headers: { cookie, origin, 'content-type': 'application/json' },
          body: JSON.stringify({ enabled, revision: revision ?? null }),
        });
        assert.equal(update.status, 200);
        const current = await read();
        assert.equal(current.enabled, enabled);
        return current;
      };
      const before = await read();
      if (launch === 1) assert.deepEqual(before, saved);
      const setup = async (action) => {
        const response = await request('/api/onboarding', {
          method: action ? 'POST' : 'GET',
          headers: { cookie, origin, 'content-type': 'application/json' },
          body: JSON.stringify(action),
        });
        assert.equal(response.status, 200, action?.action ?? 'load setup');
        return response.json();
      };
      if (!before.enabled) {
        if (launch === 1) {
          const disabled = await setup();
          assert.deepEqual(disabled.templates, []);
          assert.deepEqual(disabled.preview, preview);
        }
        await setPrebuilt(true, before.revision);
      }
      let state = await setup();
      if (launch === 0) {
        for (const step of [
          { action: 'welcome' },
          { action: 'skip' },
          { action: 'preview', id: 'stock-market' },
        ]) {
          state = await setup({ ...step, revision: state.revision });
        }
        assert.equal(state.preview.id, 'stock-market');
        preview = state.preview;
        saved = await setPrebuilt(false, (await read()).revision);
      } else {
        assert.deepEqual(state.preview, preview);
        assert.ok(state.templates.some((template) => template.id === 'stock-market'));
      }
      const page = await request('/onboarding', { headers: { cookie } });
      assert.equal(page.status, 200);
      assert.equal(readFileSync(marker, 'utf8'), record);
      assert.ok(existsSync(join(root, 'cookbook-runtime', 'application.sqlite')));
      assert.equal(existsSync(join(root, 'runtime', 'application.sqlite')), false);
    });
  }
});
