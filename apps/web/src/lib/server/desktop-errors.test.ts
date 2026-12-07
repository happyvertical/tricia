import {
  createDesktopErrorReporter,
  createMemoryOptInStore,
  type DesktopErrorReport,
} from '@happyvertical/smrt-product-kit/desktop';
import { describe, expect, it, vi } from 'vitest';
import {
  createDesktopErrorRateLimiter,
  createDesktopErrorRelayHandler,
  MAX_DESKTOP_ERROR_BYTES,
  parseGlitchTipDsn,
  validateDesktopErrorReport,
} from './desktop-errors.js';

const FAKE_DSN = 'https://secretpublickey123@glitchtip.example.test/42';

async function produceRealRedactedReport(): Promise<DesktopErrorReport> {
  let captured: DesktopErrorReport | undefined;
  const optIn = createMemoryOptInStore(true);
  const reporter = createDesktopErrorReporter({
    optIn,
    sink: (report) => {
      captured = report;
    },
  });
  await reporter.captureException(new TypeError('sensitive path /Users/alice/secret.xlsx'));
  if (!captured) throw new Error('Expected captureException to emit report');
  return captured;
}

describe('desktop error relay', () => {
  it('parses a GlitchTip DSN into its envelope endpoint and key', () => {
    expect(parseGlitchTipDsn(FAKE_DSN)).toEqual({
      envelopeUrl: 'https://glitchtip.example.test/api/42/envelope/',
      sentryKey: 'secretpublickey123',
    });
    expect(parseGlitchTipDsn('ftp://key@host/1')).toBeNull();
    expect(parseGlitchTipDsn('https://host-without-key/1')).toBeNull();
  });

  it('forwards a valid redacted DesktopErrorReport server-side when GLITCHTIP_DSN is set', async () => {
    const report = await produceRealRedactedReport();
    const sent: Array<{ url: string; headers: Headers; body: string }> = [];
    const fetchMock = (async (url: string | URL | Request, init?: RequestInit) => {
      sent.push({
        url: String(url),
        headers: new Headers(init?.headers),
        body: String(init?.body ?? ''),
      });
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const handle = createDesktopErrorRelayHandler({
      env: { GLITCHTIP_DSN: FAKE_DSN },
      fetch: fetchMock,
      now: () => 1_700_000_000_000,
    });

    const response = await handle(
      new Request('https://tricia.example.test/api/desktop-errors', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(report),
      }),
      '198.51.100.1',
    );

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ accepted: true, forwarded: true });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe('https://glitchtip.example.test/api/42/envelope/');
    expect(sent[0]?.headers.get('x-sentry-auth')).toContain('sentry_key=secretpublickey123');

    const lines = (sent[0]?.body ?? '').trim().split('\n');
    expect(lines).toHaveLength(3);
    const payload = JSON.parse(lines[2] ?? '{}') as Record<string, unknown>;
    expect(payload.exception).toEqual(report.exception);
    expect(payload.user).toBeUndefined();
    expect(payload.request).toBeUndefined();
    expect(payload.breadcrumbs).toBeUndefined();
    expect(sent[0]?.body).not.toContain('sensitive path');
    expect(sent[0]?.body).not.toContain('/Users/alice');
  });

  it('no-ops cleanly without network calls when GLITCHTIP_DSN is unset', async () => {
    const report = await produceRealRedactedReport();
    const fetchSpy = vi.fn();
    const handle = createDesktopErrorRelayHandler({
      env: {},
      fetch: fetchSpy as unknown as typeof fetch,
    });

    const response = await handle(
      new Request('https://tricia.example.test/api/desktop-errors', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(report),
      }),
      '198.51.100.2',
    );

    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ accepted: true, forwarded: false });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('accepts node:<builtin> frames emitted by smrt-product-kit/desktop and rejects arbitrary colons or paths', async () => {
    const err = new Error('event error');
    err.stack = [
      'Error: event error',
      '    at Server.emit (node:events:519:28)',
      '    at onParserExecuteCommon (node:_http_server:842:14)',
      '    at handleRequest (/Users/will/tricia/server.js:42:9)',
    ].join('\n');

    let captured: DesktopErrorReport | undefined;
    const reporter = createDesktopErrorReporter({
      optIn: createMemoryOptInStore(true),
      sink: (report) => {
        captured = report;
      },
    });
    await reporter.captureException(err);
    expect(captured).toBeDefined();

    const validated = validateDesktopErrorReport(captured);
    expect(validated).toEqual(captured);

    expect(
      validateDesktopErrorReport({
        exception: {
          values: [
            {
              type: 'Error',
              value: '[redacted]',
              stacktrace: { frames: [{ filename: 'C:secret.js', lineno: 1 }] },
            },
          ],
        },
      }),
    ).toBeNull();

    expect(
      validateDesktopErrorReport({
        exception: {
          values: [
            {
              type: 'Error',
              value: '[redacted]',
              stacktrace: { frames: [{ filename: 'https://evil.example/x.js', lineno: 1 }] },
            },
          ],
        },
      }),
    ).toBeNull();
  });

  it('rejects unredacted messages, path filenames, and extra fields', () => {
    expect(
      validateDesktopErrorReport({
        exception: {
          values: [{ type: 'Error', value: 'raw error message' }],
        },
      }),
    ).toBeNull();

    expect(
      validateDesktopErrorReport({
        exception: {
          values: [
            {
              type: 'Error',
              value: '[redacted]',
              stacktrace: { frames: [{ filename: '/Users/will/app.js', lineno: 1 }] },
            },
          ],
        },
      }),
    ).toBeNull();

    expect(
      validateDesktopErrorReport({
        exception: { values: [{ type: 'Error', value: '[redacted]' }] },
        user: { email: 'a@b.com' },
      }),
    ).toBeNull();

    expect(
      validateDesktopErrorReport({
        exception: { values: [{ type: 'Error', value: '[redacted]' }] },
        breadcrumbs: [],
      }),
    ).toBeNull();
  });

  it('enforces method, content-type, payload size cap, and rate limit', async () => {
    const report = await produceRealRedactedReport();
    let nowMs = 1000;
    const handle = createDesktopErrorRelayHandler({
      env: {},
      rateLimit: createDesktopErrorRateLimiter({ maxPerIp: 2, windowMs: 60_000, now: () => nowMs }),
    });

    const getRes = await handle(
      new Request('https://tricia.example.test/api/desktop-errors', { method: 'GET' }),
      '198.51.100.5',
    );
    expect(getRes.status).toBe(405);

    const textRes = await handle(
      new Request('https://tricia.example.test/api/desktop-errors', {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: JSON.stringify(report),
      }),
      '198.51.100.5',
    );
    expect(textRes.status).toBe(415);

    const streamTooLarge = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(MAX_DESKTOP_ERROR_BYTES + 10));
        controller.close();
      },
    });
    const bigRes = await handle(
      new Request('https://tricia.example.test/api/desktop-errors', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: streamTooLarge,
        duplex: 'half',
      } as RequestInit),
      '198.51.100.6',
    );
    expect(bigRes.status).toBe(413);

    const ok1 = await handle(
      new Request('https://tricia.example.test/api/desktop-errors', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(report),
      }),
      '198.51.100.5',
    );
    expect(ok1.status).toBe(202);

    const limited = await handle(
      new Request('https://tricia.example.test/api/desktop-errors', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(report),
      }),
      '198.51.100.5',
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBeTruthy();

    nowMs += 61_000;
    const afterWindow = await handle(
      new Request('https://tricia.example.test/api/desktop-errors', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(report),
      }),
      '198.51.100.5',
    );
    expect(afterWindow.status).toBe(202);
  });

  it('never leaks DSN or sentryKey when GlitchTip fails', async () => {
    const report = await produceRealRedactedReport();
    const handle = createDesktopErrorRelayHandler({
      env: { GLITCHTIP_DSN: FAKE_DSN },
      fetch: (async () => new Response('bad gateway', { status: 502 })) as typeof fetch,
    });

    const response = await handle(
      new Request('https://tricia.example.test/api/desktop-errors', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(report),
      }),
      '198.51.100.9',
    );
    expect(response.status).toBe(502);
    const bodyText = await response.text();
    expect(bodyText).not.toContain('secretpublickey123');
    expect(bodyText).not.toContain('glitchtip.example.test');
  });
});
