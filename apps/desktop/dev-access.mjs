// Development-only browser pairing. The desktop host's native owner-link remains authoritative.
import { execFileSync, spawn } from 'node:child_process';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const command = fileURLToPath(import.meta.url);
const browserCookie = 'tricia_dev_access';
const brokerLifetime = 5 * 60_000;
const requestLifetime = 2 * 60_000;
const origin = (port) => `http://127.0.0.1:${port}`;
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const read = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined);
function write(file, value) {
  const temporary = `${file}.new`;
  writeFileSync(temporary, JSON.stringify(value), { mode: 0o600 });
  renameSync(temporary, file);
}
function paths(root) {
  return {
    state: join(root, 'access.json'),
    pending: join(root, 'access-pending.json'),
    approval: join(root, 'access-approval.json'),
    owner: join(root, 'server.json'),
    log: join(root, 'access.log'),
    lock: join(root, 'access-operation'),
  };
}
function ownsBroker(state) {
  if (
    !state ||
    !Number.isSafeInteger(state.pid) ||
    state.pid <= 0 ||
    !/^tricia-access-[0-9a-f]{32}$/.test(state.marker)
  )
    return false;
  try {
    const commandLine = execFileSync('ps', ['-p', String(state.pid), '-o', 'command='], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return commandLine.includes(state.marker) && commandLine.includes('dev-access.mjs serve');
  } catch {
    return false;
  }
}
function alive(state) {
  return ownsBroker(state) && Date.now() < state.expiresAt;
}
function matchesOwner(owner, expected) {
  return (
    !!owner &&
    owner.pid === expected.ownerPid &&
    owner.marker === expected.ownerMarker &&
    owner.port === expected.ownerPort &&
    owner.instanceHealth &&
    typeof owner.secret === 'string'
  );
}
async function ownerHealthy(owner) {
  try {
    const result = await fetch(`${origin(owner.port)}/api/_runtime/health`, {
      signal: AbortSignal.timeout(3000),
    });
    const health = await result.json();
    return (
      result.ok &&
      health.status === 'ready' &&
      health.application === 'tricia' &&
      health.instance === owner.marker
    );
  } catch {
    return false;
  }
}

export async function openAccess(root, port) {
  const files = paths(root);
  try {
    mkdirSync(files.lock, { mode: 0o700 });
  } catch {
    throw new Error('Another browser access operation is starting');
  }
  try {
    await startAccess(root, port, files);
  } finally {
    rmSync(files.lock, { recursive: true, force: true });
  }
}

async function startAccess(root, port, files) {
  const old = read(files.state);
  const owner = read(files.owner);
  if (!owner || !(await ownerHealthy(owner)))
    throw new Error('Start a healthy Tricia dev host first');
  if (alive(old)) {
    if (!matchesOwner(owner, old))
      throw new Error(
        'Existing browser access request is for an earlier host; wait for it to expire',
      );
    console.log(
      `Open ${origin(old.port)}/ in the browser you want to sign in. Follow the pairing instructions.`,
    );
    return;
  }
  for (const file of [files.state, files.pending, files.approval]) rmSync(file, { force: true });
  const marker = `tricia-access-${randomBytes(16).toString('hex')}`;
  const log = openSync(files.log, 'a', 0o600);
  try {
    const child = spawn(process.execPath, [command, 'serve', root, String(port), marker], {
      detached: true,
      stdio: ['ignore', log, log],
      env: Object.fromEntries(
        ['PATH', 'TMPDIR', 'LANG', 'LC_ALL', 'TZ']
          .filter((key) => process.env[key])
          .map((key) => [key, process.env[key]]),
      ),
    });
    await once(child, 'spawn');
    child.unref();
  } finally {
    closeSync(log);
  }
  for (let attempt = 0; attempt < 40; attempt++) {
    const state = read(files.state);
    if (state?.marker === marker && alive(state)) {
      console.log(
        `Open ${origin(port)}/ in the browser you want to sign in. Follow the pairing instructions.`,
      );
      return;
    }
    await delay(150);
  }
  throw new Error(
    'Browser access broker did not start. Check its private log or choose a different access port.',
  );
}

export async function stopAccess(root) {
  const files = paths(root);
  try {
    mkdirSync(files.lock, { mode: 0o700 });
  } catch {
    throw new Error('Another browser access operation is active');
  }
  try {
    const state = read(files.state);
    if (ownsBroker(state)) {
      process.kill(state.pid, 'SIGTERM');
      for (let attempt = 0; attempt < 40 && ownsBroker(state); attempt++) await delay(150);
      if (ownsBroker(state)) throw new Error('Browser access broker did not stop');
    }
    for (const file of [files.state, files.pending, files.approval]) rmSync(file, { force: true });
    console.log('Browser access broker stopped.');
  } finally {
    rmSync(files.lock, { recursive: true, force: true });
  }
}

export function approveAccess(root, code) {
  const files = paths(root);
  const state = read(files.state);
  const request = read(files.pending);
  if (
    !alive(state) ||
    !request ||
    request.marker !== state.marker ||
    Date.now() >= request.expiresAt ||
    code.toUpperCase() !== request.code ||
    !matchesOwner(read(files.owner), state)
  ) {
    throw new Error(
      'No matching live browser request. Request a new pairing code in that browser.',
    );
  }
  // An approval may only match the browser which received this challenge.
  writeFileSync(
    files.approval,
    JSON.stringify({ marker: state.marker, requestId: request.requestId }),
    { mode: 0o600, flag: 'wx' },
  );
  console.log('Browser request approved. Continue in that browser.');
}

function cookie(req) {
  const value = req.headers.cookie
    ?.split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${browserCookie}=`));
  return value?.slice(browserCookie.length + 1);
}
function page(res, status, body) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'same-origin',
    'x-content-type-options': 'nosniff',
    'content-security-policy':
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  });
  res.end(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Tricia local development access</title><style>body{font:16px system-ui;max-width:38rem;margin:4rem auto;padding:1rem;color:#222}button{font:inherit;padding:.65rem 1rem}code{font-size:1.4em}</style><h1>Tricia local access</h1>${body}</html>`,
  );
}
function pairingPage(res, request, csrf) {
  page(
    res,
    200,
    `<p>Confirm this browser with the following code:</p><p><code>${request.code}</code></p><p>Approve this exact request from the local development runner, then continue.</p><form action="/complete" method="post"><input type="hidden" name="csrf" value="${csrf}"><button>Continue after approval</button></form>`,
  );
}
async function formToken(req) {
  if (!req.headers['content-type']?.startsWith('application/x-www-form-urlencoded'))
    return undefined;
  let body = '';
  for await (const chunk of req) {
    body += chunk.toString('utf8');
    if (body.length > 512) return undefined;
  }
  const fields = new URLSearchParams(body);
  const values = fields.getAll('csrf');
  return values.length === 1 && /^[0-9a-f]{64}$/.test(values[0]) ? values[0] : undefined;
}

function sessionCookie(response) {
  const cookies = response.headers
    .getSetCookie()
    .filter((value) => /^smrt_[0-9a-f]{24}_sid=[^;\s]+(?:;|$)/.test(value));
  if (cookies.length !== 1) return undefined;
  const value = cookies[0];
  const attributes = value
    .split(';')
    .slice(1)
    .map((part) => part.trim().toLowerCase());
  if (
    !attributes.includes('httponly') ||
    !attributes.includes('path=/') ||
    !attributes.some((part) => part === 'samesite=lax' || part === 'samesite=strict') ||
    attributes.some((part) => part.startsWith('domain=')) ||
    !attributes.some((part) => /^max-age=[1-9][0-9]*$/.test(part))
  )
    return undefined;
  return value;
}

export async function serve(
  root,
  port,
  marker,
  { requestLifetimeMs = requestLifetime, brokerLifetimeMs = brokerLifetime } = {},
) {
  const files = paths(root);
  const owner = read(files.owner);
  if (!owner || !(await ownerHealthy(owner))) throw new Error('Dev host is not healthy');
  const state = {
    marker,
    pid: process.pid,
    port,
    ownerPid: owner.pid,
    ownerMarker: owner.marker,
    ownerPort: owner.port,
    expiresAt: Date.now() + brokerLifetimeMs,
  };
  const ownOrigin = origin(port);
  let pending;
  let consumed = false;
  let finished = false;
  const csrfSecret = randomBytes(32);
  const tokenFor = (nonce, action) =>
    createHmac('sha256', csrfSecret)
      .update(action)
      .update('\0')
      .update(nonce)
      .update('\0')
      .update(action === '/complete' ? (pending?.requestId ?? '') : '')
      .digest('hex');
  const requestLive = () =>
    !consumed && Date.now() < state.expiresAt && matchesOwner(read(files.owner), state);
  function expirePending() {
    if (pending && Date.now() >= pending.expiresAt) {
      pending = undefined;
      rmSync(files.pending, { force: true });
      rmSync(files.approval, { force: true });
    }
  }
  function cleanup() {
    if (read(files.state)?.marker === marker)
      for (const file of [files.state, files.pending, files.approval])
        rmSync(file, { force: true });
  }
  const server = createServer(async (req, res) => {
    try {
      const site = req.headers['sec-fetch-site'];
      const requestOrigin = req.headers.origin;
      if (
        req.socket.remoteAddress !== '127.0.0.1' ||
        req.headers.host !== `127.0.0.1:${port}` ||
        (requestOrigin && requestOrigin !== ownOrigin) ||
        site === 'cross-site' ||
        site === 'same-site'
      ) {
        const reason =
          req.socket.remoteAddress !== '127.0.0.1'
            ? 'peer'
            : req.headers.host !== `127.0.0.1:${port}`
              ? 'host'
              : requestOrigin && requestOrigin !== ownOrigin
                ? requestOrigin === 'null'
                  ? 'origin-null'
                  : 'origin-foreign'
                : 'fetch-site';
        console.log(`Browser access denied: ${reason}`);
        page(res, 403, '<p>This local request was denied.</p>');
        return;
      }
      if (!requestLive()) {
        page(
          res,
          410,
          '<p>This access request has expired. Start another from the development runner.</p>',
        );
        return;
      }
      expirePending();
      let nonce = cookie(req);
      const validNonce = /^[A-Za-z0-9_-]{43}$/.test(nonce ?? '');
      const matchesPending = () => !!pending && validNonce && sha256(nonce) === pending.browserId;
      if (req.method === 'GET' && req.url === '/') {
        if (matchesPending()) pairingPage(res, pending, tokenFor(nonce, '/complete'));
        else {
          // Each browser must obtain both the host-scoped nonce and its action-bound form token.
          nonce = randomBytes(32).toString('base64url');
          res.setHeader(
            'Set-Cookie',
            `${browserCookie}=${nonce}; HttpOnly; SameSite=Strict; Path=/; Max-Age=300`,
          );
          page(
            res,
            200,
            `<p>Pair this browser with the running local Tricia development app.</p><form action="/request" method="post"><input type="hidden" name="csrf" value="${tokenFor(nonce, '/request')}"><button>Request local access</button></form>`,
          );
        }
        return;
      }
      if (req.method === 'POST' && ['/request', '/complete'].includes(req.url)) {
        const supplied = await formToken(req);
        // A request body can arrive slowly. Recheck host identity, broker lifetime and pending
        // request expiry after the asynchronous body read, before any approval is considered.
        if (!requestLive()) {
          page(res, 410, '<p>This access request has expired.</p>');
          return;
        }
        expirePending();
        if (
          !validNonce ||
          !supplied ||
          !timingSafeEqual(
            Buffer.from(supplied, 'hex'),
            Buffer.from(tokenFor(nonce, req.url), 'hex'),
          )
        ) {
          console.log('Browser access denied: form-token');
          page(
            res,
            403,
            '<p>This local form was denied. Reload the access page and try again.</p>',
          );
          return;
        }
      }
      if (req.method === 'POST' && req.url === '/request') {
        if (pending && !matchesPending()) {
          page(res, 409, '<p>Another browser has a pending request.</p>');
          return;
        }
        if (!pending) {
          pending = {
            marker,
            requestId: randomBytes(32).toString('hex'),
            browserId: sha256(nonce),
            code: randomBytes(6).toString('hex').toUpperCase(),
            expiresAt: Date.now() + requestLifetimeMs,
          };
          write(files.pending, pending);
        }
        pairingPage(res, pending, tokenFor(nonce, '/complete'));
        return;
      }
      if (req.method === 'POST' && req.url === '/complete') {
        const approval = read(files.approval);
        if (
          !requestLive() ||
          !matchesPending() ||
          Date.now() >= pending.expiresAt ||
          approval?.marker !== marker ||
          approval.requestId !== pending?.requestId
        ) {
          page(
            res,
            403,
            '<p>Browser request has not been approved. Return to the request and try again.</p><form action="/" method="get"><button>Return</button></form>',
          );
          return;
        }
        // Consume before the asynchronous canonical call. No replay or second browser can claim it.
        consumed = true;
        rmSync(files.pending, { force: true });
        rmSync(files.approval, { force: true });
        const current = read(files.owner);
        if (!matchesOwner(current, state) || !(await ownerHealthy(current))) {
          page(res, 410, '<p>The Tricia host restarted. Start another access request.</p>');
          finish();
          return;
        }
        const latest = read(files.owner);
        if (finished || !matchesOwner(latest, state) || latest.secret !== current.secret) {
          page(res, 410, '<p>The Tricia host restarted. Start another access request.</p>');
          finish();
          return;
        }
        // The wrapper's reusable launch secret remains in private process memory. Only the approved
        // browser receives the canonical, scoped HttpOnly session cookie, never a launch URL.
        const claim = await fetch(
          `${origin(owner.port)}/api/_runtime/owner-link?launch=${encodeURIComponent(latest.secret)}`,
          {
            redirect: 'manual',
            signal: AbortSignal.timeout(15_000),
            headers: {
              'user-agent': req.headers['user-agent']?.slice(0, 512) || 'Tricia local access',
            },
          },
        );
        const session = sessionCookie(claim);
        if (finished) {
          page(res, 410, '<p>This access request has expired.</p>');
          return;
        }
        if (claim.status !== 302 || claim.headers.get('location') !== '/' || !session) {
          page(
            res,
            403,
            '<p>Tricia did not issue an owner session. Start another access request if needed.</p>',
          );
          finish();
          return;
        }
        res.setHeader('Set-Cookie', [
          session,
          `${browserCookie}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
        ]);
        page(
          res,
          200,
          `<p>This browser is signed in.</p><p><a href="${origin(owner.port)}/" rel="noreferrer">Open Tricia</a></p>`,
        );
        finish();
        return;
      }
      page(res, 404, '<p>Page not found.</p>');
    } catch {
      if (res.headersSent) {
        res.end();
        if (consumed) finish();
        return;
      }
      page(
        res,
        500,
        '<p>Browser access failed. Start another request from the development runner.</p>',
      );
      if (consumed) finish();
    }
  });
  function finish() {
    if (finished) return;
    finished = true;
    consumed = true;
    cleanup();
    process.off('SIGTERM', finish);
    server.close();
    server.closeIdleConnections();
  }
  await new Promise((accept, reject) =>
    server.once('error', reject).listen(port, '127.0.0.1', accept),
  );
  write(files.state, state);
  process.once('SIGTERM', finish);
  setTimeout(finish, brokerLifetimeMs).unref();
  return finish;
}

if (process.argv[1] && resolve(process.argv[1]) === command && process.argv[2] === 'serve') {
  const [, , , root, port, marker] = process.argv;
  serve(root, Number(port), marker).catch(() => {
    console.error('Browser access broker failed to start.');
    process.exitCode = 1;
  });
}
