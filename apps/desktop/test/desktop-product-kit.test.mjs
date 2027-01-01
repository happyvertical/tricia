import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseProductConfig } from '@happyvertical/smrt-desktop/bundler';
import { createDesktopRequestHandler } from '../src/desktop-server.js';
import {
  createFileOptInStore,
  createTriciaDesktopRuntime,
  DEFAULT_GITHUB_RELEASES_URL,
  DEFAULT_RELAY_URL,
  fetchLatestGitHubReleaseVersion,
  resolveRelayUrl,
  resolveUpdateFeedUrl,
} from '../src/product-kit.js';

const here = dirname(fileURLToPath(import.meta.url));
const desktopDir = resolve(here, '..');
const tempDirs = [];

function makeTempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'tricia-desktop-test-'));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('Tricia desktop bundle & secret hygiene', () => {
  it('sets Native as the product preset and keeps both Design Pack accents', () => {
    const config = parseProductConfig(readFileSync(join(desktopDir, 'smrt-desktop.json'), 'utf8'));
    assert.deepEqual(config.theme, { preset: 'native', windowMaterial: 'none' });
    assert.equal(config.accent, '#1a1a1a');
    assert.equal(config.accentDark, '#e6e6e6');
  });

  it('keeps the Android label and app ID aligned with Tricia Desktop', () => {
    // The hosted Android shell reads package.json directly, without a server bundle.
    const androidDir = join(desktopDir, '../android');
    const android = JSON.parse(readFileSync(join(androidDir, 'smrt-android.json'), 'utf8'));
    const app = JSON.parse(readFileSync(join(androidDir, android.app, 'package.json'), 'utf8'));
    const product = JSON.parse(readFileSync(join(desktopDir, 'smrt-desktop.json'), 'utf8'));
    assert.equal(app.displayName, product.displayName);
    assert.equal(android.applicationId, product.bundleId);
  });

  it('uses one locked SMRT and SDK cohort for both the launcher and builder', () => {
    const desktop = JSON.parse(readFileSync(join(desktopDir, 'package.json'), 'utf8'));
    const builder = JSON.parse(readFileSync(join(desktopDir, 'builder/package.json'), 'utf8'));
    const packages = { ...desktop.devDependencies, ...desktop.dependencies };
    assert.equal(packages['@happyvertical/smrt-app-shell'], undefined);
    for (const [name, version] of Object.entries({
      ...builder.devDependencies,
      ...builder.dependencies,
    })) {
      if (name.startsWith('@happyvertical/')) assert.equal(packages[name], version, name);
    }
  });

  it('ships the selected build entry and required adapter files', () => {
    const output = join(desktopDir, 'build');
    const entry = readFileSync(join(output, 'index.js'), 'utf8');
    assert.match(entry, /builder\/build\/embed\.js/);
    assert.doesNotMatch(entry, /@happyvertical\/smrt-app-shell\/embed/);
    for (const path of [
      'build/handler.js',
      'build/client',
      'build/server',
      'dist/engine/app-worker.js',
      'worker-bundle/manifest.json',
      'worker-bundle/app-worker.js',
    ]) {
      assert.equal(existsSync(join(output, 'builder', path)), true, path);
    }
    assert.match(entry, /@happyvertical\/smrt-desktop\/profile/);
    for (const path of ['handler.js', 'client', 'server']) {
      assert.equal(existsSync(join(output, 'cookbook', path)), true);
    }
  });

  it('embeds zero Work secrets, product keys, or GlitchTip DSNs in source or built output', () => {
    const filesToCheck = [
      join(desktopDir, 'server.js'),
      join(desktopDir, 'smrt-desktop.json'),
      join(desktopDir, 'src', 'product-kit.js'),
      join(desktopDir, 'src', 'desktop-server.js'),
      join(desktopDir, 'src', 'desktop-ui.js'),
    ];
    const builtEntry = join(desktopDir, 'build', 'index.js');
    assert.equal(existsSync(builtEntry), true, 'Expected apps/desktop/build/index.js to be built');
    filesToCheck.push(builtEntry);

    const forbiddenPatterns = [
      /WORK_SUPPORT_SECRET/,
      /WORK_SUPPORT_PRODUCT_KEY/,
      /GLITCHTIP_DSN/,
      /PUBLIC_GLITCHTIP_DSN/,
      /SENTRY_DSN/,
      /x-work-support-/i,
      /https?:\/\/[A-Za-z0-9]{10,}@[^/\s]*glitchtip/i,
      /https?:\/\/[A-Za-z0-9]{10,}@[^/\s]*sentry/i,
    ];

    for (const file of filesToCheck) {
      const content = readFileSync(file, 'utf8');
      for (const pattern of forbiddenPatterns) {
        assert.equal(
          pattern.test(content),
          false,
          `Forbidden secret/DSN pattern ${pattern} matched in ${file}`,
        );
      }
    }
  });
});

describe('Tricia desktop product-kit runtime', () => {
  it('defaults relay URL to https://tricia.happyvertical.com and rejects insecure remote URLs', () => {
    assert.equal(resolveRelayUrl({}), DEFAULT_RELAY_URL);
    assert.equal(
      resolveRelayUrl({ TRICIA_RELAY_URL: 'http://127.0.0.1:4173/' }),
      'http://127.0.0.1:4173',
    );
    assert.throws(() => resolveRelayUrl({ TRICIA_RELAY_URL: 'http://tricia.happyvertical.com' }));
    assert.throws(() =>
      resolveRelayUrl({ TRICIA_RELAY_URL: 'https://user:pass@relay.example.test' }),
    );
  });

  it('keeps crash reporting strictly off by default and stops immediately when turned off', async () => {
    const dataDir = makeTempDir();
    const deliveries = [];
    const fakeFetch = async (url, init) => {
      deliveries.push({
        url: String(url),
        headers: new Headers(init?.headers),
        body: String(init?.body ?? ''),
      });
      return new Response(JSON.stringify({ accepted: true, forwarded: true }), { status: 202 });
    };

    const runtime = createTriciaDesktopRuntime({
      currentVersion: '0.1.0',
      platform: 'darwin',
      dataDir,
      env: { TRICIA_RELAY_URL: 'https://tricia.happyvertical.com' },
      fetch: fakeFetch,
    });

    assert.equal(runtime.optInStore.isEnabled(), false);
    const blocked = await runtime.errors.captureException(
      new Error('secret /Users/will/file.xlsx'),
    );
    assert.equal(blocked, false);
    assert.equal(deliveries.length, 0);

    // Corrupt settings file must still fail closed (false).
    writeFileSync(join(dataDir, 'privacy-settings.json'), '{broken json', 'utf8');
    assert.equal(runtime.optInStore.isEnabled(), false);

    // Opt in and verify persistence across reloads + strict redaction.
    runtime.optInStore.setEnabled(true);
    const reloaded = createFileOptInStore({ dataDir });
    assert.equal(reloaded.isEnabled(), true);

    const sent = await runtime.errors.captureException(
      new TypeError('sensitive workbook path /Users/alice/payroll.xlsx'),
    );
    assert.equal(sent, true);
    assert.equal(deliveries.length, 1);
    assert.equal(deliveries[0].url, 'https://tricia.happyvertical.com/api/desktop-errors');
    const payload = JSON.parse(deliveries[0].body);
    assert.equal(payload.exception.values[0].type, 'TypeError');
    assert.equal(payload.exception.values[0].value, '[redacted]');
    assert.equal(deliveries[0].body.includes('/Users/alice'), false);
    assert.equal(deliveries[0].body.includes('sensitive workbook'), false);
    assert.equal(payload.user, undefined);
    assert.equal(payload.request, undefined);
    assert.equal(payload.breadcrumbs, undefined);

    // Turning opt-in off stops reporting immediately.
    runtime.optInStore.setEnabled(false);
    const afterOptOut = await runtime.errors.captureException(new Error('should not send'));
    assert.equal(afterOptOut, false);
    assert.equal(deliveries.length, 1);
  });

  it('reads GitHub Releases feed for update awareness and forwards support reports without secrets', async () => {
    const dataDir = makeTempDir();
    const calls = [];
    const fakeFetch = async (url, init) => {
      const target = String(url);
      calls.push({
        url: target,
        headers: Object.fromEntries(new Headers(init?.headers).entries()),
        body: init?.body,
      });
      if (target === DEFAULT_GITHUB_RELEASES_URL) {
        return new Response(JSON.stringify({ version: '0.2.0' }), { status: 200 });
      }
      if (target.endsWith('/api/support/guest-session')) {
        return new Response(
          JSON.stringify({
            ok: true,
            guestToken: 'sg1.fake-token',
            externalUserId: 'guest:1',
            expiresAtMs: Date.now() + 60_000,
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        );
      }
      if (target.endsWith('/api/support/requests')) {
        const headers = new Headers(init?.headers);
        if (!headers.get('x-support-guest-token')) {
          return new Response(JSON.stringify({ error: 'Unauthorized', code: 'unauthorized' }), {
            status: 401,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify({
            ok: true,
            submissionId: 'sub-1',
            caseNumber: 'SUP-42',
            status: 'received',
            created: true,
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    };

    const runtime = createTriciaDesktopRuntime({
      currentVersion: '0.1.0',
      platform: 'darwin',
      dataDir,
      fetch: fakeFetch,
    });

    const snapshot = await runtime.update.check();
    assert.equal(snapshot.status, 'update_available');
    assert.equal(snapshot.latestVersion, '0.2.0');

    const res = await runtime.support.report({
      category: 'bug',
      description: 'Export preview misaligned',
    });
    assert.equal(res.caseNumber, 'SUP-42');

    const submitCall = calls.findLast((c) => c.url.endsWith('/api/support/requests'));
    assert.ok(submitCall);
    assert.equal(submitCall.headers['x-support-guest-token'], 'sg1.fake-token');
    assert.equal(
      Object.keys(submitCall.headers).some((h) => h.startsWith('x-work-')),
      false,
    );
    const submitBody = JSON.parse(String(submitCall.body));
    assert.equal(submitBody.diagnostics.app.appVersion, '0.1.0');
    assert.equal(submitBody.diagnostics.app.updateStatus, 'update_available');
    assert.equal(submitBody.diagnostics.app.latestVersion, '0.2.0');
  });
});

describe('Tricia desktop update feed', () => {
  it('defaults to the desktop-latest latest.json and parses a Tauri-style body', async () => {
    assert.equal(
      DEFAULT_GITHUB_RELEASES_URL,
      'https://github.com/happyvertical/tricia/releases/download/desktop-latest/latest.json',
    );
    assert.equal(resolveUpdateFeedUrl({}), DEFAULT_GITHUB_RELEASES_URL);
    assert.equal(
      resolveUpdateFeedUrl({ TRICIA_UPDATE_FEED_URL: 'https://x.test/f.json' }),
      'https://x.test/f.json',
    );

    let requested;
    const version = await fetchLatestGitHubReleaseVersion({
      fetch: async (url) => {
        requested = String(url);
        return new Response(
          JSON.stringify({
            version: 'v0.3.1',
            notes: 'Notes',
            pub_date: '2026-12-01T00:00:00Z',
            platforms: { 'darwin-aarch64': { signature: 'sig', url: 'https://x.test/a.tar.gz' } },
          }),
          { status: 200 },
        );
      },
    });
    assert.equal(requested, DEFAULT_GITHUB_RELEASES_URL);
    assert.equal(version, '0.3.1');
  });
});

describe('Tricia desktop help fallback', () => {
  async function withServer(relayEnabled, run) {
    const runtime = createTriciaDesktopRuntime({
      currentVersion: '0.1.0',
      platform: 'darwin',
      fetch: async (url) =>
        String(url).endsWith('/api/support/status') && relayEnabled
          ? new Response(JSON.stringify({ enabled: true }), { status: 200 })
          : new Response('{}', { status: 404 }),
    });
    const handler = createDesktopRequestHandler({
      shellHandler: (_req, res) => res.end('x'),
      runtime,
    });
    const server = http.createServer((req, res) => void handler(req, res));
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    try {
      await run(`http://127.0.0.1:${server.address().port}`);
    } finally {
      await new Promise((r) => server.close(r));
    }
  }

  it('exposes GitHub help links and copyable non-personal details in status', async () => {
    await withServer(false, async (base) => {
      const status = await (await fetch(`${base}/api/desktop/status`)).json();
      assert.equal(status.supportEnabled, false);
      assert.equal(
        status.help.discussionsUrl,
        'https://github.com/happyvertical/tricia/discussions',
      );
      assert.equal(
        status.help.issuesUrl,
        'https://github.com/happyvertical/tricia/issues/new/choose',
      );
      assert.match(status.help.diagnosticsText, /Tricia version: 0\.1\.0/);
      assert.match(status.help.diagnosticsText, /Platform: darwin/);
      assert.equal(/\/Users|\\/.test(status.help.diagnosticsText), false);
    });
  });

  it('serves the hidden fallback markup and wiring, and keeps relay state for the UI', async () => {
    await withServer(true, async (base) => {
      const status = await (await fetch(`${base}/api/desktop/status`)).json();
      assert.equal(status.supportEnabled, true);
      const html = await (await fetch(`${base}/_desktop/support`)).text();
      assert.match(html, /<div id="help-fallback"[^>]*hidden>/);
      assert.ok(html.includes('github.com/happyvertical/tricia/discussions'));
      assert.ok(html.includes('github.com/happyvertical/tricia/issues/new/choose'));
      assert.ok(html.includes('id="help-diagnostics"'));
      const js = await (await fetch(`${base}/_desktop/support.js`)).text();
      assert.ok(js.includes('showHelpFallback(status)'));
      assert.ok(js.includes('helpFallback.hidden = true'));
    });
  });
});

describe('Tricia desktop HTTP server & UI affordances', () => {
  async function verifySupportRoutes(injectSupportWidget) {
    const dataDir = makeTempDir();
    const runtime = createTriciaDesktopRuntime({
      currentVersion: '0.1.0',
      platform: 'darwin',
      dataDir,
      fetch: async (url) => {
        if (String(url).endsWith('/api/support/status')) {
          return new Response(JSON.stringify({ enabled: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response('{}', { status: 404 });
      },
    });

    const shellHtml = '<html><body><main>Shell</main></body></html>';
    const shellHandler = (req, res) => {
      if (req.url === '/api/_runtime/health') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end('{"ok":true}');
        return;
      }
      if (req.url === '/setup') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<html><body><main>Setup</main></body></html>');
        return;
      }
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'content-length': String(Buffer.byteLength(shellHtml)),
      });
      res.end(shellHtml);
    };

    const handler = createDesktopRequestHandler({ shellHandler, runtime, injectSupportWidget });
    const server = http.createServer((req, res) => void handler(req, res));
    await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    try {
      const uiRes = await fetch(`${base}/_desktop/support`);
      assert.equal(uiRes.status, 200);
      const uiHtml = await uiRes.text();
      assert.ok(uiHtml.includes('Report a problem'));
      assert.ok(uiHtml.includes('Send redacted crash and error reports'));

      const statusRes = await fetch(`${base}/api/desktop/status`);
      assert.equal(statusRes.status, 200);
      const statusJson = await statusRes.json();
      assert.equal(statusJson.sendErrorReports, false);
      assert.equal(statusJson.relayUrl, 'https://tricia.happyvertical.com');

      const toggleRes = await fetch(`${base}/api/desktop/privacy`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sendErrorReports: true }),
      });
      assert.equal(toggleRes.status, 200);
      assert.deepEqual(await toggleRes.json(), { sendErrorReports: true });
      assert.equal(runtime.optInStore.isEnabled(), true);

      // Cross-origin CSRF attempt is rejected.
      const csrfRes = await fetch(`${base}/api/desktop/privacy`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://evil.example',
          'sec-fetch-site': 'cross-site',
        },
        body: JSON.stringify({ sendErrorReports: false }),
      });
      assert.equal(csrfRes.status, 403);
      assert.equal(runtime.optInStore.isEnabled(), true);

      const privacyRes = await fetch(`${base}/api/desktop/privacy`);
      assert.equal(privacyRes.status, 200);
      assert.deepEqual(await privacyRes.json(), { sendErrorReports: true });

      const homeRes = await fetch(`${base}/`, { headers: { accept: 'text/html' } });
      assert.equal(homeRes.status, 200);
      const homeHtml = await homeRes.text();
      assert.equal(Number(homeRes.headers.get('content-length')), Buffer.byteLength(homeHtml));
      if (injectSupportWidget === false) {
        assert.equal(homeHtml, shellHtml);
      } else {
        assert.ok(homeHtml.includes('href="/_desktop/support"'));
        assert.ok(homeHtml.includes('href="/_desktop/widget.css"'));
        assert.ok(homeHtml.includes('src="/_desktop/widget.js"'));
      }

      const setupRes = await fetch(`${base}/setup`, { headers: { accept: 'text/html' } });
      const setupHtml = await setupRes.text();
      assert.equal(setupHtml.includes('/_desktop/support'), false);

      const healthRes = await fetch(`${base}/api/_runtime/health`);
      assert.equal(healthRes.status, 200);
      assert.deepEqual(await healthRes.json(), { ok: true });
    } finally {
      await new Promise((resolveClose) => server.close(resolveClose));
    }
  }

  it('preserves Support & Privacy and injects the legacy widget by default', async () => {
    await verifySupportRoutes();
  });

  it('preserves Support & Privacy and passes through shell HTML in account-menu mode', async () => {
    await verifySupportRoutes(false);
  });

  it('keeps the support page available without a duplicate floating widget in account menu mode', async () => {
    const shellHandler = (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<html><body><main>Host</main></body></html>');
    };
    const handler = createDesktopRequestHandler({ shellHandler, injectSupportWidget: false });
    const server = http.createServer((req, res) => void handler(req, res));
    await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      const home = await fetch(base, { headers: { accept: 'text/html' } });
      assert.equal(await home.text(), '<html><body><main>Host</main></body></html>');
      const support = await fetch(`${base}/_desktop/support`);
      assert.equal(support.status, 200);
      assert.match(await support.text(), /Report a problem/);
    } finally {
      await new Promise((resolveClose) => server.close(resolveClose));
    }
  });

  it('preserves HTML integrity when shellHandler streams Uint8Array chunks (adapter-node behavior)', async () => {
    const dataDir = makeTempDir();
    const runtime = createTriciaDesktopRuntime({
      currentVersion: '0.1.0',
      platform: 'darwin',
      dataDir,
    });

    const encoder = new TextEncoder();
    const shellHandler = (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.write(encoder.encode('<!doctype html><html><body><main>'));
      res.write(encoder.encode('App Shell</main></body></html>'));
      res.end();
    };

    const handler = createDesktopRequestHandler({ shellHandler, runtime });
    const server = http.createServer((req, res) => void handler(req, res));
    await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
    const { port } = server.address();

    try {
      const res = await fetch(`http://127.0.0.1:${port}/`, { headers: { accept: 'text/html' } });
      assert.equal(res.status, 200);
      const html = await res.text();
      assert.ok(html.includes('<!doctype html><html><body><main>App Shell</main>'));
      assert.ok(html.includes('href="/_desktop/support"'));
      assert.equal(html.includes('60,33,100'), false);
    } finally {
      await new Promise((resolveClose) => server.close(resolveClose));
    }
  });
});
