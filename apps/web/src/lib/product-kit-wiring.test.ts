import {
  enableAnalytics,
  publicAnalyticsVariables,
} from '@happyvertical/smrt-product-kit/analytics';
import {
  createHandleServerError,
  initServerErrorReporting,
  resetServerErrorReporting,
} from '@happyvertical/smrt-product-kit/errors';
import {
  createHandleClientError,
  initBrowserErrorReporting,
} from '@happyvertical/smrt-product-kit/errors/browser';
import * as Sentry from '@sentry/sveltekit';
import { afterEach, describe, expect, it, vi } from 'vitest';

const FAKE_DSN = 'https://publickey@glitchtip.invalid/7';

afterEach(async () => {
  resetServerErrorReporting();
  await Sentry.close(100);
  delete (globalThis as Record<string, unknown>).window;
});

describe('apps/web product-kit analytics & error wiring', () => {
  it('analytics is a no-op when MATOMO_URL / MATOMO_SITE_ID are unset and forwards route templates when set', async () => {
    expect(publicAnalyticsVariables({})).toEqual({});
    expect(publicAnalyticsVariables({ MATOMO_URL: 'https://matomo.example.test' })).toEqual({});

    const publicVars = publicAnalyticsVariables({
      MATOMO_URL: 'https://matomo.example.test',
      MATOMO_SITE_ID: '12',
      WORK_SUPPORT_SECRET: 'must-not-leak',
    });
    expect(publicVars).toEqual({
      MATOMO_URL: 'https://matomo.example.test',
      MATOMO_SITE_ID: '12',
    });

    const hits: Array<{ endpoint: string; params: URLSearchParams }> = [];
    const fakeFetch = (async (endpoint: string, init: { body: URLSearchParams }) => {
      hits.push({ endpoint, params: new URLSearchParams(init.body) });
      return new Response(null);
    }) as unknown as typeof fetch;

    (globalThis as Record<string, unknown>).window = {
      location: { origin: 'https://tricia.happyvertical.com' },
    };

    const callbacks: Array<() => void> = [];
    const currentRoute = '/docs/';
    const analytics = enableAnalytics({
      env: publicVars,
      afterNavigate: (cb) => callbacks.push(cb),
      routeId: () => currentRoute,
      development: false,
      fetch: fakeFetch,
    });
    expect(analytics.enabled).toBe(true);
    for (const cb of callbacks) cb();
    await new Promise((r) => setTimeout(r, 0));

    expect(hits).toHaveLength(1);
    expect(hits[0]?.endpoint).toBe('https://matomo.example.test/matomo.php');
    expect(hits[0]?.params.get('cookie')).toBe('0');
    expect(hits[0]?.params.get('url')).toBe('https://tricia.happyvertical.com/docs/');
  });

  it('server error reporting is disabled when GLITCHTIP_DSN is unset and redacts 5xx errors when set', async () => {
    const sdkNoop = { init: vi.fn(), captureException: vi.fn() };
    const disabled = initServerErrorReporting({ sdk: sdkNoop, env: {} });
    expect(disabled.enabled).toBe(false);
    expect(sdkNoop.init).not.toHaveBeenCalled();

    resetServerErrorReporting();

    const envelopes: unknown[] = [];
    const transport = () => ({
      send: async (env: unknown) => {
        envelopes.push(env);
        return {};
      },
      flush: async () => true,
    });

    const enabled = initServerErrorReporting({
      sdk: Sentry,
      env: { GLITCHTIP_DSN: FAKE_DSN },
      transport,
    });
    expect(enabled.enabled).toBe(true);

    const handleError = createHandleServerError(enabled);
    handleError({
      error: new Error('secret database password'),
      event: { request: { method: 'POST' }, route: { id: '/api/desktop-errors' } },
      message: 'Internal Error',
      status: 500,
    });
    await enabled.flush?.(1000);

    const events = envelopes.flatMap((envelope) =>
      ((envelope as [unknown, Array<[{ type: string }, Record<string, unknown>]>])[1] ?? [])
        .filter(([header]) => header.type === 'event')
        .map(([, payload]) => payload),
    );
    expect(events).toHaveLength(1);
    expect(events[0]?.tags).toEqual({
      method: 'POST',
      route: '/api/desktop-errors',
      status: '500',
    });
    expect(JSON.stringify(events[0])).not.toContain('secret database password');
  });

  it('browser error reporting is disabled when PUBLIC_GLITCHTIP_DSN is unset', () => {
    const sdk = { init: vi.fn(), captureException: vi.fn() };
    const reporter = initBrowserErrorReporting({ sdk, env: {} });
    expect(reporter.enabled).toBe(false);
    expect(sdk.init).not.toHaveBeenCalled();
    expect(
      createHandleClientError(reporter)({ error: new Error('x'), status: 404, message: '' }),
    ).toEqual({
      message: 'Not found',
    });
  });
});
