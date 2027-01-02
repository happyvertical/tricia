import { createI18nContext } from '@happyvertical/smrt-ui/i18n';
import { type Component, mount, tick, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import Harness from '../../i18n/__tests__/AcceptedFindingsHarness.svelte';
import { messageCatalog } from '../../i18n/catalog.js';
import type { MarketStockSetup } from '../ui/market-stock.ts';
import MarketStock from './MarketStock.svelte';

const setup: MarketStockSetup = {
  waiting: false,
  settings: null,
  products: [{ skuId: 'sku-1', code: 'M1', name: 'Mug', active: true }],
  locations: [{ id: 'location-1', name: 'Shop' }],
};
let instance: ReturnType<typeof mount> | undefined;
afterEach(async () => {
  if (instance) await unmount(instance);
  instance = undefined;
  vi.unstubAllGlobals();
});

async function render(data: MarketStockSetup, locale = 'en') {
  const messages = Object.fromEntries(
    messageCatalog.messages
      .filter((message) => message.locale === locale)
      .map(({ key, template }) => [key, template]),
  );
  instance = mount(Harness, {
    target: document.body,
    props: {
      store: createI18nContext({ locale, messages }),
      component: MarketStock as unknown as Component<Record<string, unknown>>,
      viewProps: { setup: data },
    },
  });
  await tick();
}

it('requires an explicit selection and approval and submits SKU ids, not names', async () => {
  const settings = { locationId: 'location-1', skuUnits: { 'sku-1': 'each' } };
  const fetch = vi.fn(async () => new Response(JSON.stringify({ settings })));
  vi.stubGlobal('fetch', fetch);
  await render(setup, 'es');
  const location = document.querySelector('select');
  const unit = document.querySelector('input');
  const button = document.querySelector('button');
  if (!location || !unit || !button) throw new Error('Stock setup is missing.');
  expect(location.value).toBe('');
  expect(unit.value).toBe('');
  expect(button.textContent).toContain('Aprobar ajustes de inventario');
  expect(document.body.textContent).toContain('Mug · M1');
  location.value = settings.locationId;
  unit.value = 'each';
  expect(fetch).not.toHaveBeenCalled();
  button.click();
  await vi.waitFor(() =>
    expect(document.querySelector('[role=status]')?.textContent).toContain(
      'Ajustes de inventario aprobados.',
    ),
  );
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith(
    '/api/shell/market-stock',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify(settings),
    }),
  );
});

it('shows saved units, including hidden products, without approving on load', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await render({
    ...setup,
    settings: { locationId: 'location-1', skuUnits: { 'sku-1': 'bag' } },
    products: [{ ...setup.products[0], active: false }],
  });
  expect(document.querySelector('select')?.value).toBe('location-1');
  expect(document.querySelector('input')?.value).toBe('bag');
  expect(document.querySelector('input')?.readOnly).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
});

it('offers no approval with missing choices or waiting changes', async () => {
  await render({ ...setup, waiting: true });
  expect(document.querySelector('button')).toBeNull();
  expect(document.body.textContent).toContain(
    'Apply or discard waiting changes',
  );
});
