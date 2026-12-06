import { createInMemorySupportClient } from '@happyvertical/smrt-product-kit/support/testing';
import { describe, expect, it } from 'vitest';
import { createTriciaSupportHandler, handleSupportEvent } from './support.js';

function makeEvent(url: string, init: RequestInit = {}, clientIp = '198.51.100.10') {
  return {
    request: new Request(url, init),
    getClientAddress: () => clientIp,
  };
}

describe('Tricia web support relay', () => {
  it('disables support routes cleanly when WORK_SUPPORT_* variables are unset', async () => {
    const handler = createTriciaSupportHandler({ env: {} });
    expect(handler.enabled).toBe(false);

    const statusRes = await handleSupportEvent(
      makeEvent('https://tricia.example.test/api/support/status'),
      handler,
    );
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toEqual({ enabled: false });

    const guestRes = await handleSupportEvent(
      makeEvent('https://tricia.example.test/api/support/guest-session', { method: 'POST' }),
      handler,
    );
    expect(guestRes.status).toBe(503);
  });

  it('throws on partial configuration without exposing secret values', () => {
    expect(() =>
      createTriciaSupportHandler({
        env: {
          WORK_SUPPORT_URL: 'https://work.example.test',
          WORK_SUPPORT_SECRET: 'super-secret-value-never-leaked',
        },
      }),
    ).toThrowError(/WORK_SUPPORT_PRODUCT_KEY/);
  });

  it('mints guest sessions, submits and lists cases, and hides admin routes', async () => {
    const { client } = createInMemorySupportClient();
    const handler = createTriciaSupportHandler({
      config: {
        baseUrl: 'https://work.example.test',
        productKey: 'tricia',
        secret: 'test-signing-secret',
      },
      client,
    });
    expect(handler.enabled).toBe(true);

    const statusRes = await handleSupportEvent(
      makeEvent('https://tricia.example.test/api/support/status'),
      handler,
    );
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toEqual({ enabled: true });

    const guestRes = await handleSupportEvent(
      makeEvent('https://tricia.example.test/api/support/guest-session', { method: 'POST' }),
      handler,
    );
    expect(guestRes.status).toBe(201);
    const { guestToken } = (await guestRes.json()) as { guestToken: string };
    expect(guestToken).toMatch(/^sg1\./);

    const submitRes = await handleSupportEvent(
      makeEvent('https://tricia.example.test/api/support/requests', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-support-guest-token': guestToken,
        },
        body: JSON.stringify({
          submissionId: 'sub-1',
          category: 'bug',
          description: 'Workbook import froze on row 10',
          clientInfo: { version: '0.1.0', platform: 'darwin' },
        }),
      }),
      handler,
    );
    expect(submitRes.status).toBe(201);
    const created = (await submitRes.json()) as { submissionId: string; caseNumber: string };
    expect(created.submissionId).toBe('sub-1');

    const listRes = await handleSupportEvent(
      makeEvent('https://tricia.example.test/api/support/requests', {
        headers: { 'x-support-guest-token': guestToken },
      }),
      handler,
    );
    expect(listRes.status).toBe(200);
    const listed = (await listRes.json()) as { submissions: Array<{ submissionId: string }> };
    expect(listed.submissions).toHaveLength(1);
    expect(listed.submissions[0]?.submissionId).toBe('sub-1');

    const adminRes = await handleSupportEvent(
      makeEvent('https://tricia.example.test/api/support/admin/cases', {
        headers: { 'x-support-guest-token': guestToken },
      }),
      handler,
    );
    expect(adminRes.status).toBe(404);
  });

  it('uses getClientAddress() rather than spoofable X-Forwarded-For for rate limiting', async () => {
    const { client } = createInMemorySupportClient();
    const seenIps: Array<string | undefined> = [];
    const handler = createTriciaSupportHandler({
      config: {
        baseUrl: 'https://work.example.test',
        productKey: 'tricia',
        secret: 'test-signing-secret',
      },
      client,
      rateLimit: ({ ip }) => {
        seenIps.push(ip);
      },
    });

    await handleSupportEvent(
      makeEvent(
        'https://tricia.example.test/api/support/guest-session',
        {
          method: 'POST',
          headers: { 'x-forwarded-for': '203.0.113.99' },
        },
        '198.51.100.42',
      ),
      handler,
    );
    expect(seenIps).toEqual(['198.51.100.42']);
  });

  it('maps adapter-node 413 stream aborts to 413 payload_too_large instead of 500', async () => {
    const { client } = createInMemorySupportClient();
    const handler = createTriciaSupportHandler({
      config: {
        baseUrl: 'https://work.example.test',
        productKey: 'tricia',
        secret: 'test-signing-secret',
      },
      client,
    });

    const guestRes = await handleSupportEvent(
      makeEvent('https://tricia.example.test/api/support/guest-session', { method: 'POST' }),
      handler,
    );
    const { guestToken } = (await guestRes.json()) as { guestToken: string };

    const stream413 = new ReadableStream({
      start(controller) {
        controller.error(Object.assign(new Error('Payload Too Large'), { status: 413 }));
      },
    });
    const res = await handleSupportEvent(
      makeEvent('https://tricia.example.test/api/support/requests', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-support-guest-token': guestToken,
        },
        body: stream413,
        duplex: 'half',
      } as RequestInit),
      handler,
    );
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({
      error: 'Support request exceeds body size limit',
      code: 'payload_too_large',
    });
  });
});
