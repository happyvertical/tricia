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
  let completed = false;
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
    completed = true;
  } finally {
    sidecar.kill('SIGTERM');
    const timeout = setTimeout(() => sidecar.kill('SIGKILL'), 10_000);
    const [exitCode] = await closed;
    clearTimeout(timeout);
    // A failed boot or application assertion already explains the failure.
    if (completed) assert.equal(exitCode, 0);
  }
}

function backupClient({ request, cookie, origin }) {
  return async (method, path, body) => {
    const response = await request(`/api/shell/backup${path}`, {
      method,
      headers: { cookie, origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    // Never put a recovery code into diagnostics.
    assert.equal(response.status, 200, `${method} backup${path} returned ${response.status}`);
    return response.json();
  };
}

async function saveSnapshot(backup, folder) {
  await backup('PUT', '', { target: 'folder', folder });
  const { code } = await backup('POST', '/code', {});
  await backup('PUT', '/code', { code });
  const deadline = Date.now() + 20000;
  while ((await backup('GET', '')).running && Date.now() < deadline) await delay(100);
  const found = await backup('POST', '/restore/find', { folder });
  assert.ok(found.sets[0]?.snapshots.length);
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
      const backup = backupClient({ request, cookie, origin });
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
        await saveSnapshot(backup, folder);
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

async function approveStarter({ request, cookie, origin }, id) {
  const post = (path, body) =>
    request(path, {
      method: 'POST',
      headers: { cookie, origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const selection = { surface: 'welcome', id };
  const stage = async (body) => {
    const response = await post('/api/shell/templates', body);
    assert.equal(response.status, 200, await response.clone().text());
    return (await response.json()).result;
  };
  const { attempt } = await stage(selection);
  assert.ok(attempt);
  assert.equal((await stage({ ...selection, attempt })).attempt, attempt);
  const complete = () => post('/api/shell/onboarding/complete', { start: 'template', attempt });
  assert.equal((await complete()).status, 409);
  const before = await request('/api/shell/describe', { headers: { cookie } });
  assert.deepEqual((await before.json()).models, {});

  let review;
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const response = await request('/api/shell/changes', { headers: { cookie } });
    assert.equal(response.status, 200);
    review = await response.json();
    if (review.canApply) break;
    await delay(150);
  }
  assert.equal(review?.canApply, true, JSON.stringify(review?.blockers));
  const approved = await post('/api/shell/changes/apply', {
    expect: review.digest,
    generation: review.generation,
    welcomeAttempt: attempt,
  });
  assert.equal(approved.status, 200, await approved.clone().text());
  assert.equal((await complete()).status, 200);
  return post;
}

test('a fresh owner can review a template without AI and reopen a customer invoice', {
  timeout: 120_000,
  skip: process.platform === 'win32' && 'This probe checks graceful POSIX shutdown',
}, async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tricia-welcome-launch-')));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const records = '/api/shell/records';
  const name = 'Harvest Market';
  let customer;
  let invoice;
  let line;

  // Launch zero can be an older installation in an upgrade rehearsal.
  await withSidecar(root, 1, false, async (session) => {
    const post = await approveStarter(session, 'customers-invoices');
    const create = async (model, data) => {
      const response = await post(`${records}/${model}`, data);
      assert.equal(response.status, 201, await response.clone().text());
      const { id } = await response.json();
      assert.ok(id);
      return id;
    };
    customer = await create('Customer', { name });
    invoice = await create('Invoice', { customer, number: 'INV-7', status: 'Draft' });
    line = await create('InvoiceLine', {
      document: invoice,
      description: 'Seeded rye',
      quantity: 3,
      unitPrice: 650,
    });
  });
  await withSidecar(root, 2, false, async ({ request, cookie }) => {
    const read = async (model, id) => {
      const response = await request(`${records}/${model}/${id}`, { headers: { cookie } });
      assert.equal(response.status, 200);
      return response.json();
    };
    assert.equal((await read('Customer', customer)).name, name);
    assert.equal((await read('Invoice', invoice)).customer, customer);
    const item = await read('InvoiceLine', line);
    assert.equal(item.document, invoice);
    assert.equal(item.quantity, 3);
    assert.equal(item.unitPrice, 650);
  });
});

test('the packed inventory starter saves a reviewed workbook once and reopens the stock', {
  timeout: 150_000,
  skip: process.platform === 'win32' && 'This probe checks graceful POSIX shutdown',
}, async (t) => {
  const { stockWorkbook } = await import('./support/stock-workbook.mjs');
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tricia-inventory-launch-')));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const workbook = await stockWorkbook();
  const folder = join(root, 'backup');
  const list = async ({ request, cookie }, model) => {
    const response = await request(`/api/shell/records/${model}`, { headers: { cookie } });
    assert.equal(response.status, 200, await response.clone().text());
    return (await response.json()).records;
  };
  await withSidecar(root, 1, false, async (session) => {
    const { request, cookie, origin } = session;
    const catalog = await request('/api/shell/templates', { headers: { cookie } });
    const starter = (await catalog.json()).templates.find((t) => t.id === 'products-and-inventory');
    assert.deepEqual(
      starter?.recipes.map((r) => r.id),
      ['products.simple', 'inventory.stock'],
    );
    await approveStarter(session, starter.id);
    const send = async (step, mapping, reviewed) => {
      const body = new FormData();
      if (mapping) body.set('mapping', JSON.stringify(mapping));
      body.set('workbook', workbook, 'stock.xlsx');
      if (reviewed) body.set('reviewed', reviewed);
      const response = await request(`/api/shell/import/packages/${step}`, {
        method: 'POST',
        headers: { cookie, origin },
        body,
      });
      assert.equal(response.status, 200, await response.clone().text());
      return response.json();
    };
    const { mapping, review } = await send('stock');
    assert.equal(review.tables[0].total.sum, 20);
    assert.ok(review.fingerprint);
    assert.deepEqual(await list(session, 'Product'), []);
    for (let attempt = 0; attempt < 2; attempt++) {
      assert.equal((await send('apply', mapping, review.fingerprint)).status, 'imported');
    }
    assert.equal((await list(session, 'StockMovement')).length, 2);
    await saveSnapshot(backupClient(session), folder);
  });
  await withSidecar(root, 2, false, async (session) => {
    assert.equal((await list(session, 'StockMovement')).length, 2);
    const restored = await backupClient(session)('POST', '/restore', { source: 'folder', folder });
    assert.ok(restored.restore.prepared);
  });
  await withSidecar(root, 3, false, async (session) => {
    const levels = await list(session, 'StockLevel');
    assert.deepEqual(
      levels.map((row) => Number(row.qty)).sort((a, b) => a - b),
      [8, 12],
    );
    const products = await list(session, 'Product');
    assert.deepEqual(products.map((row) => row.name).sort(), ['Raisin bun', 'Seeded rye']);
  });
});

test('a reviewed stock sheet supplies a sale and its reversal on the local desktop', {
  timeout: 150_000,
  skip: process.platform === 'win32' && 'This probe checks graceful POSIX shutdown',
}, async (t) => {
  const { stockWorkbook } = await import('./support/stock-workbook.mjs');
  const { randomUUID } = await import('node:crypto');
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tricia-market-launch-')));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  await withSidecar(root, 1, false, async (session) => {
    const { request, cookie, origin } = session;
    const json = async (response, status = 200) => {
      assert.equal(response.status, status, await response.clone().text());
      return response.json();
    };
    const read = async (path) => json(await request(path, { headers: { cookie } }));
    const post = await approveStarter(session, 'sales-and-stock');
    assert.deepEqual((await read('/api/shell/documents/items')).items, []);
    const workbook = await stockWorkbook();
    const load = async (step, details) => {
      const body = new FormData();
      body.set('workbook', workbook, 'stock.xlsx');
      for (const [key, value] of Object.entries(details)) body.set(key, value);
      return json(
        await request(`/api/shell/import/packages/${step}`, {
          method: 'POST',
          headers: { cookie, origin },
          body,
        }),
      );
    };
    const { review, mapping } = await load('stock', {});
    await load('apply', { mapping: JSON.stringify(mapping), reviewed: review.fingerprint });
    const setupRoute = '/api/shell/market-stock';
    const { setup } = await read(setupRoute);
    assert.equal(setup.settings, null);
    assert.equal(setup.locations.length, 1);
    assert.equal(setup.products.length, 2);
    const settings = {
      locationId: setup.locations[0].id,
      skuUnits: Object.fromEntries(setup.products.map(({ skuId }) => [skuId, 'each'])),
    };
    await json(await post(setupRoute, settings));
    assert.deepEqual((await read(setupRoute)).setup.settings, settings);
    const create = async (model, data) =>
      json(await post(`/api/shell/records/${model}`, data), 201);
    const person = await create('Profile', { name: 'Sample customer' });
    const customer = await create('Customer', { profileId: person.id });
    const { skuId } = setup.products.find(({ name }) => name === 'Seeded rye');
    const available = async () => {
      const { records } = await read('/api/shell/records/StockLevel');
      return Number(records.find((row) => row.skuId === skuId && row.state === 'available').qty);
    };
    const operation = async (name, data, operationId = randomUUID()) => {
      const response = await post(`/api/shell/package-operations/commerce.market-stock/${name}`, {
        ...data,
        operationId,
        effectiveAt: '2026-12-24T12:00:00.000Z',
      });
      return (await json(response)).result;
    };
    const { receipt } = await operation('createDraftOrder', {
      customerId: customer.id,
      currency: 'CAD',
      lines: [{ skuId, quantity: 3, unitPrice: 650 }],
    });
    assert.equal(receipt.totalAmount, 1950);
    assert.equal(await available(), 12);
    const order = { contractId: receipt.contractId };
    const operationId = randomUUID();
    await operation('postMarketSale', order, operationId);
    assert.equal(await available(), 9);
    assert.equal((await operation('postMarketSale', order, operationId)).replayed, true);
    assert.equal(await available(), 9);
    await operation('reverseMarketSale', order);
    assert.equal(await available(), 12);
  });
});

test('a PDF retry keeps one original and only the reviewed revision can be closed', {
  timeout: 120_000,
  skip: process.platform === 'win32' && 'This probe checks graceful POSIX shutdown',
}, async (t) => {
  const { pdf } = await import('../builder/src/test/pdf.ts');
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tricia-invoice-launch-')));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const bytes = pdf(['Invoice 4417 total 120.50', 'Second page text']);
  const items = '/api/shell/documents/items';
  let id;
  await withSidecar(root, 1, false, async ({ cookie, origin, request }) => {
    const body = new FormData();
    body.set('file', new File([bytes], 'sample-invoice.pdf', { type: 'application/pdf' }));
    const requestId = crypto.randomUUID();
    const upload = (body) =>
      request(items, {
        method: 'POST',
        body,
        headers: { origin, cookie, 'Idempotency-Key': requestId },
      });
    const r = await upload(body);
    assert.equal(r.status, 202);
    id = (await r.json()).id;
    assert.ok(id);
    const repeated = await upload(body);
    assert.equal(repeated.status, 202);
    assert.deepEqual(await repeated.json(), { id, duplicate: true });
    const different = new FormData();
    different.set(
      'file',
      new File([pdf(['Different invoice'])], 'sample-invoice.pdf', { type: 'application/pdf' }),
    );
    const refused = await upload(different);
    assert.equal(refused.status, 400);
    for (let i = 0; i < 120; i++) {
      const list = await (await request(items, { headers: { cookie } })).json();
      assert.equal(list.items.length, 1);
      if (list.items.some((row) => row.item.id === id && row.state === 'unresolved')) return;
      await delay(250);
    }
    throw Error('Timed out waiting for invoice review');
  });
  await withSidecar(root, 2, false, async ({ cookie, origin, request }) => {
    const path = `${items}/${id}`;
    const loaded = await request(path, { headers: { cookie } });
    assert.equal(loaded.status, 200);
    const { view } = await loaded.json();
    assert.match(JSON.stringify(view), /Invoice 4417 total 120\.50/);
    assert.match(JSON.stringify(view), /Second page text/);
    const address = view.evidence[0].viewUrl;
    assert.ok(address.startsWith(`${path}/`));
    assert.ok([401, 403].includes((await request(address)).status));
    const file = await request(address, { headers: { cookie } });
    assert.equal(file.status, 200);
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes);
    const resolve = (match) =>
      request(`${path}/resolve`, {
        method: 'POST',
        headers: { cookie, origin, 'content-type': 'application/json', 'if-match': match },
        body: JSON.stringify({ requestId: crypto.randomUUID() }),
      });
    assert.equal((await resolve('"stale"')).status, 412);
    assert.equal((await resolve(loaded.headers.get('etag'))).status, 200);
    assert.equal(
      (await (await request(items, { headers: { cookie } })).json()).items[0].state,
      'resolved',
    );
  });
});
