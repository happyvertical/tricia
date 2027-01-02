import { EngineError } from '../../engine/index.ts';
import type {
  MarketStockSettings,
  MarketStockSetup,
} from '../ui/market-stock.ts';
import { getHost } from './host.ts';
import { HttpError } from './http.ts';
import { type Principal, principalFor } from './owner.ts';

const SALE = 'commerce.market-stock';
const BINDING = 'stock';

// The package may include its own binding id. Only the two owner-editable
// fields belong in the form and its response.
function settingsOf(value: unknown): MarketStockSettings | null {
  if (value === null) return null;
  const { locationId, skuUnits } = value as MarketStockSettings;
  return { locationId, skuUnits };
}

export async function marketStockSetup(owner: Principal) {
  const host = await getHost();
  return readSetup(host, principalFor(owner, host.def));
}

async function readSetup(
  host: Awaited<ReturnType<typeof getHost>>,
  caller: ReturnType<typeof principalFor>,
) {
  if (!host.def.recipes.includes(SALE)) return null;
  const binding = (await host.packageBindings(caller)).find(
    (b) => b.recipe === SALE && b.binding === BINDING && b.needsSettings,
  );
  if (!binding) return null;
  const setup: MarketStockSetup = {
    waiting: host.frozen,
    settings: settingsOf(binding.settings),
    locations: [],
    products: [],
  };
  // The Products read itself waits behind structural changes.
  if (setup.waiting) return setup;

  const operations = await host.packageOperations(caller);
  if (
    !operations.some(
      (o) =>
        o.recipe === SALE &&
        o.name === 'postMarketSale' &&
        o.effect === 'write',
    ) ||
    !operations.some(
      (o) =>
        o.recipe === 'products.simple' &&
        o.name === 'listStockProducts' &&
        o.effect === 'read',
    ) ||
    host.def.models.InventoryLocation?.extends !==
      '@happyvertical/smrt-inventory:InventoryLocation'
  )
    return null;

  // A simple catalogue keeps its SKUs private. Use the package's declared
  // read to obtain the stock IDs, never Product.id or a guessed SKU.
  const { products } = (await host.packageOperation(
    caller,
    'products.simple',
    'listStockProducts',
    {},
  )) as {
    products: {
      skuId: string;
      name: string;
      skuCode: string;
      active: boolean;
    }[];
  };
  setup.products = products.map(({ skuId, name, skuCode, active }) => ({
    skuId,
    name,
    code: skuCode,
    active,
  }));
  const locations = await host.list(caller, 'InventoryLocation', 501);
  if (locations.length > 500)
    throw new HttpError(409, 'Too many stock locations to show.');
  setup.locations = locations
    .filter((row) => row.active === true)
    .map((row) => ({ id: String(row.id), name: String(row.name) }));
  return setup;
}

function validText(value: unknown): value is string {
  return (
    typeof value === 'string' && value.length > 0 && value.trim() === value
  );
}

export async function approveMarketStock(
  owner: Principal,
  body: Record<string, unknown>,
) {
  const { locationId, skuUnits } = body;
  const invalid = () =>
    new HttpError(400, 'Check the stock location and product units.');
  if (
    Object.keys(body).length !== 2 ||
    !validText(locationId) ||
    !skuUnits ||
    typeof skuUnits !== 'object' ||
    Array.isArray(skuUnits) ||
    !Object.keys(skuUnits).length ||
    !Object.entries(skuUnits).every(
      ([sku, unit]) => validText(sku) && validText(unit),
    )
  )
    throw invalid();

  const host = await getHost();
  const version = host.version;
  const caller = principalFor(owner, host.def);
  const setup = await readSetup(host, caller);
  if (!setup) throw new HttpError(404, 'Market stock setup is unavailable.');
  if (setup.waiting)
    throw new EngineError(
      'Apply or discard waiting changes first.',
      'changes_waiting',
    );
  const units = skuUnits as Record<string, string>;
  const products = new Map(setup.products.map((p) => [p.skuId, p]));
  if (
    !setup.locations.some((l) => l.id === locationId) ||
    Object.keys(units).some(
      (sku) =>
        !products.has(sku) ||
        (!products.get(sku)?.active &&
          setup.settings?.skuUnits[sku] !== units[sku]),
    ) ||
    // Do not silently drop a unit used by an existing order, even for a
    // product that has since been hidden.
    Object.keys(setup.settings?.skuUnits ?? {}).some(
      (sku) => !Object.hasOwn(units, sku),
    )
  )
    throw invalid();

  if (version !== host.version)
    throw new EngineError('The app changed. Review the stock settings again.', 'refused');
  const saved = await host.approvePackageBinding(caller, SALE, BINDING, {
    locationId,
    skuUnits: units,
  });
  return settingsOf(saved.settings);
}
