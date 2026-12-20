import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { approveAccess, openAccess } from '../dev-access.mjs';

const launch = 'fixture-launch-capability';
const marker = 'test-host-instance';
const sessionCookie = `smrt_${'a'.repeat(24)}_sid=fixture-session; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax`;
const origin = (port) => `http://127.0.0.1:${port}`;
const listen = (server) =>
  new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const close = (server) =>
  new Promise((resolve) => {
    server.close(resolve);
    server.closeIdleConnections();
  });

async function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'tricia-access-'));
  let claims = 0;
  const host = createServer((req, res) => {
    if (req.url === '/api/_runtime/health') {
      res.end(JSON.stringify({ status: 'ready', application: 'tricia', instance: marker }));
    } else if (req.url === `/api/_runtime/owner-link?launch=${launch}`) {
      claims++;
      res
        .writeHead(302, {
          location: '/',
          'set-cookie': [sessionCookie, 'unrelated=ignored; Path=/'],
        })
        .end();
    } else {
      res.writeHead(403).end();
    }
  });
  const port = await listen(host);
  const reserve = createServer();
  const accessPort = await listen(reserve);
  await close(reserve);
  writeFileSync(
    join(root, 'server.json'),
    JSON.stringify({ pid: process.pid, port, marker, secret: launch, instanceHealth: true }),
    { mode: 0o600 },
  );
  t.after(async () => {
    const statePath = join(root, 'access.json');
    if (existsSync(statePath)) {
      const state = JSON.parse(readFileSync(statePath));
      try {
        const command = execFileSync('ps', ['-p', String(state.pid), '-o', 'command='], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        });
        if (command.includes(state.marker) && command.includes('dev-access.mjs serve'))
          process.kill(state.pid, 'SIGTERM');
      } catch {}
    }
    await close(host);
    rmSync(root, { recursive: true, force: true });
  });
  await openAccess(root, accessPort);
  return { root, access: origin(accessPort), app: origin(port), claims: () => claims };
}

const formToken = (html) => html.match(/name="csrf" value="([0-9a-f]{64})"/)?.[1];
async function browser(access) {
  const response = await fetch(`${access}/`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('referrer-policy'), 'same-origin');
  const setCookie = response.headers.getSetCookie()[0];
  assert.match(setCookie, /HttpOnly; SameSite=Strict/);
  const csrf = formToken(await response.text());
  assert.ok(csrf);
  return { cookie: setCookie.split(';')[0], csrf };
}
function post(access, path, cookie, csrf, headers = {}) {
  return fetch(`${access}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      ...(cookie && { cookie }),
      ...headers,
    },
    body: new URLSearchParams({ csrf }),
    redirect: 'manual',
  });
}

test('pairing authorizes one exact browser without exposing the reusable launch capability', async (t) => {
  const { root, access, app, claims } = await fixture(t);
  const first = await browser(access);
  const other = await browser(access);
  assert.equal(
    (
      await post(access, '/request', first.cookie, first.csrf, {
        origin: 'https://example.invalid',
      })
    ).status,
    403,
  );
  assert.equal(
    (await post(access, '/request', first.cookie, first.csrf, { origin: 'null' })).status,
    403,
  );
  assert.equal(
    (await post(access, '/request', first.cookie, first.csrf, { 'sec-fetch-site': 'cross-site' }))
      .status,
    403,
  );
  assert.equal((await post(access, '/request', first.cookie, other.csrf)).status, 403);
  assert.equal((await post(access, '/request', '', first.csrf)).status, 403);
  assert.equal(claims(), 0);
  // IAB-like form navigation can omit Origin. A valid nonce and action-bound token are mandatory.
  const request = await post(access, '/request', first.cookie, first.csrf);
  assert.equal(request.status, 200);
  const html = await request.text();
  const code = html.match(/<code>([0-9A-F]{12})<\/code>/)?.[1];
  const complete = formToken(html);
  assert.ok(code && complete);
  assert.equal((await post(access, '/complete', first.cookie, complete)).status, 403);
  assert.equal((await post(access, '/request', other.cookie, other.csrf)).status, 409);
  assert.ok(!existsSync(join(root, 'access-approval.json')));
  assert.throws(() => approveAccess(root, 'invalid-code'), /No matching live/);
  approveAccess(root, code);
  assert.equal((await post(access, '/complete', other.cookie, complete)).status, 403);
  assert.equal((await post(access, '/complete', first.cookie, first.csrf)).status, 403);
  assert.equal(claims(), 0);
  const approved = await post(access, '/complete', first.cookie, complete);
  assert.equal(approved.status, 200);
  assert.equal(approved.headers.get('location'), null);
  const confirmation = await approved.text();
  assert.ok(confirmation.includes(`href="${app}/" rel="noreferrer">Open Tricia</a>`));
  assert.ok(!confirmation.includes(launch) && !confirmation.includes('fixture-session'));
  assert.deepEqual(
    approved.headers.getSetCookie().filter((value) => value.startsWith('smrt_')),
    [sessionCookie],
  );
  assert.ok(!approved.headers.getSetCookie().some((value) => value.startsWith('unrelated=')));
  assert.equal(claims(), 1);
  const replay = await post(access, '/complete', first.cookie, complete).catch(() => null);
  assert.ok(!replay || replay.status >= 400);
  assert.equal(claims(), 1);
});
