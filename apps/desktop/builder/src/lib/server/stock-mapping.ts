import { isDeepStrictEqual } from 'node:util';
import type { WorkbookPackagePlan } from '../../engine/index.ts';

// Tricia's local opening-stock layout. It follows the same validation,
// review, owner checks and replay rules as a proposed mapping. It only
// appears when the installed recipes expose all three write operations.
export const stockMapping = {
  version: 1,
  tables: [
    {
      key: 'stock',
      sheet: 'Stock',
      headerRow: 1,
      columns: { code: 'Code', item: 'Item', qty: 'Quantity' },
      names: ['code', 'item'],
      count: 'qty',
      unique: ['code'],
      steps: [
        {
          key: 'product',
          recipe: 'products.simple',
          operation: 'setupStockProduct',
          each: ['code'],
          identity: ['skuCode'],
          figures: ['name'],
          input: { name: { column: 'item' }, skuCode: { column: 'code' } },
        },
        {
          key: 'place',
          recipe: 'inventory.stock',
          operation: 'setupLocation',
          each: [],
          identity: ['name', 'mode'],
          figures: [],
          input: { name: { value: 'Shop' }, mode: { value: 'named' } },
        },
        {
          key: 'opening',
          recipe: 'inventory.stock',
          operation: 'postReceipt',
          unless: { column: 'qty', equals: 0 },
          identity: ['skuId', 'locationId'],
          figures: ['qty'],
          input: {
            skuId: { step: 'product', result: 'skuId' },
            locationId: { step: 'place', result: 'id' },
            qty: { column: 'qty' },
          },
        },
      ],
    },
  ],
};

/** Always show the quantity the plan will post, including a skipped zero.
 * Other layouts retain the full step review instead of a stock summary. */
export function stockPreview(input: unknown, plan: WorkbookPackagePlan) {
  if (!isDeepStrictEqual(input, stockMapping)) return undefined;
  const products = plan.runs.filter((run) => run.step === 'product');
  const location = plan.runs.find((run) => run.step === 'place')?.input.name;
  if (typeof location !== 'string') return undefined;
  const quantities = new Map<string, number>();
  for (const {
    step,
    input: { skuId, qty },
  } of plan.runs) {
    if (step !== 'opening') continue;
    if (!skuId || typeof skuId !== 'object' || typeof qty !== 'number')
      return undefined;
    quantities.set(skuId.run, qty);
  }
  const items = products.slice(0, 25).map(({ id, input }) => ({
    code: String(input.skuCode),
    name: String(input.name),
    quantity: quantities.get(id) ?? 0,
  }));
  return { location, totalItems: products.length, items };
}
