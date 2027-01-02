import { randomUUID } from 'node:crypto';
import { createSheet, createWorkbook } from '@happyvertical/spreadsheets';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  importWorkbookPackages,
  reviewWorkbookPackageImport,
} from '../../engine/index.ts';
import { GET, POST } from '../../routes/api/shell/market-stock/+server.ts';
import { getHost } from './host.ts';
import { openCloudShell } from './cloud-test-support.ts';
import { type Principal, principalFor, runAs } from './owner.ts';
import * as phones from './phone-sessions.ts';
import { stockMapping } from './stock-mapping.ts';
import { openShell, type ShellHarness } from './test-support.ts';

const url = new URL('http://localhost/api/shell/market-stock');
function send(
  who: Principal | null,
  body?: unknown,
  headers: Record<string, string> = {},
  principalKind = 'human',
) {
  const request = new Request(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!Object.hasOwn(headers, 'origin'))
    request.headers.set('origin', url.origin);
  else if (headers.origin === '') request.headers.delete('origin');
  return (body === undefined ? GET : POST)({
    url,
    request,
    locals: who
      ? { user: { id: who.id }, tenantId: who.tenantId, principalKind }
      : {},
  } as never);
}

it('has no hosted route even for an owner', async () => {
  const shell = await openCloudShell();
  try {
    expect((await send(shell.a)).status).toBe(404);
    expect((await send(shell.a, {})).status).toBe(404);
  } finally {
    await shell.close();
  }
});

it('offers no setup in an app without the stock recipe', async () => {
  const shell = await openShell();
  try {
    expect(await (await send(shell.owner)).json()).toEqual({ setup: null });
    expect(
      (await send(shell.owner, { locationId: 'x', skuUnits: { y: 'bag' } }))
        .status,
    ).toBe(404);
  } finally {
    await shell.close();
  }
});

describe('stock setup for market sales', () => {
  let shell: ShellHarness;
  let host: Awaited<ReturnType<typeof getHost>>;
  let settings: { locationId: string; skuUnits: Record<string, string> };
  let skuId: string;
  let productId: string;
  const caller = () => principalFor(shell.owner, host.def);

  beforeAll(async () => {
    shell = await openShell({
      packages: ['profiles', 'products', 'inventory', 'commerce'].map(
        (name) => `@happyvertical/smrt-${name}`,
      ),
      packagesFrom: new URL('../../../../package.json', import.meta.url),
    });
    host = await runAs(shell.owner, getHost);
    for (const recipe of [
      'products.simple',
      'inventory.stock',
      'profiles.identity',
      'commerce.customers',
      'commerce.sales',
      'commerce.market-stock',
    ]) {
      await host.execute(
        caller(),
        { type: 'enableRecipe', recipe },
        {
          author: shell.owner.id,
          approved: true,
        },
      );
    }
    const sheet = createSheet('Stock');
    for (const [r, values] of [
      ['Code', 'Item', 'Quantity'],
      ['M1', 'Mug', 4],
    ].entries())
      for (const [c, value] of values.entries())
        sheet.cells.set(r + 1, c + 1, {
          value,
          type: typeof value === 'number' ? 'number' : 'text',
        });
    const book = createWorkbook([sheet]);
    const plan = await reviewWorkbookPackageImport(
      host,
      caller(),
      book,
      stockMapping,
    );
    const receipt = await importWorkbookPackages(
      host,
      caller(),
      book,
      stockMapping,
      plan.fingerprint,
    );
    const { productId: product, skuId: sku } = receipt.answers[plan.runs[0].id];
    productId = String(product);
    skuId = String(sku);
    settings = {
      locationId: String(receipt.answers[plan.runs[1].id].id),
      skuUnits: { [skuId]: 'each' },
    };
  }, 120_000);

  afterAll(async () => {
    await shell?.close();
  });

  it('reads the imported SKU and stock location without approving them', async () => {
    const answer = await send(shell.owner);
    expect(answer.status).toBe(200);
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(await answer.json()).toEqual({
      setup: {
        waiting: false,
        settings: null,
        products: [{ skuId, code: 'M1', name: 'Mug', active: true }],
        locations: [{ id: settings.locationId, name: 'Shop' }],
      },
    });
    expect(skuId).not.toBe(productId);
    expect((await host.packageBindings(caller()))[0].settings).toBeNull();
  });

  it('refuses strangers, members, foreign tenants, agents, bearer keys and other origins', async () => {
    for (const body of [undefined, settings]) {
      expect((await send(null, body)).status).toBe(401);
      for (const who of [
        shell.member,
        shell.stranger,
        { ...shell.owner, tenantId: randomUUID() },
      ])
        expect((await send(who, body)).status).toBe(403);
      expect((await send(shell.owner, body, {}, 'agent')).status).toBe(403);
      expect(
        (await send(shell.owner, body, { authorization: 'Bearer test' }))
          .status,
      ).toBe(403);
      expect(
        (await send(shell.owner, body, { origin: 'https://elsewhere.test' }))
          .status,
      ).toBe(403);
    }
    expect((await send(shell.owner, settings, { origin: '' })).status).toBe(
      403,
    );
    expect(
      (await send(shell.owner, undefined, { 'sec-fetch-site': 'cross-site' })).status,
    ).toBe(403);
    const paired = vi.spyOn(phones, 'isPhoneRequest').mockResolvedValue(true);
    try {
      expect((await send(shell.owner)).status).toBe(403);
      expect((await send(shell.owner, settings)).status).toBe(403);
    } finally {
      paired.mockRestore();
    }
  });

  it('requires the declared read and refuses waiting changes', async () => {
    const operations = await host.packageOperations(caller());
    const list = vi
      .spyOn(host, 'packageOperations')
      .mockResolvedValue(
        operations.filter((op) => op.name !== 'listStockProducts'),
      );
    try {
      expect(await (await send(shell.owner)).json()).toEqual({ setup: null });
      expect((await send(shell.owner, settings)).status).toBe(404);
    } finally {
      list.mockRestore();
    }
    host.setFrozen(true);
    try {
      expect(await (await send(shell.owner)).json()).toMatchObject({
        setup: { waiting: true },
      });
      expect((await send(shell.owner, settings)).status).toBe(409);
    } finally {
      host.setFrozen(false);
    }
    expect((await host.packageBindings(caller()))[0].settings).toBeNull();
  });

  it('rejects other bindings, unknown records and invalid units without saving', async () => {
    for (const bad of [
      { ...settings, recipe: 'commerce.purchase-stock' },
      { ...settings, binding: 'other' },
      { ...settings, locationId: randomUUID() },
      ...[
        null,
        [],
        {},
        { [productId]: 'each' },
        { [randomUUID()]: 'each' },
        { [skuId]: ' ' },
        { [skuId]: ' each' },
        { [skuId]: 1 },
      ].map((skuUnits) => ({ ...settings, skuUnits })),
    ])
      expect((await send(shell.owner, bad)).status).toBe(400);
    expect((await host.packageBindings(caller()))[0].settings).toBeNull();
  });

  it('saves exactly the chosen units and location and reads them back', async () => {
    const answer = await send(shell.owner, settings);
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ settings });
    expect(await (await send(shell.owner)).json()).toMatchObject({
      setup: { settings },
    });
    expect(await host.packageBindings(caller())).toMatchObject([
      { recipe: 'commerce.market-stock', binding: 'stock', settings },
    ]);
  });
});
