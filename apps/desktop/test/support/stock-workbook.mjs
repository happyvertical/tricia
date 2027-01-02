import { createSheet, createWorkbook, getSpreadsheets } from '@happyvertical/spreadsheets';

export async function stockWorkbook() {
  const sheet = createSheet('Stock');
  const rows = [
    ['Code', 'Item', 'Quantity'],
    ['RYE', 'Seeded rye', 12],
    ['BUN', 'Raisin bun', 8],
  ];
  for (const [row, values] of rows.entries()) {
    for (const [col, value] of values.entries()) {
      sheet.cells.set(row + 1, col + 1, {
        value,
        type: typeof value === 'number' ? 'number' : 'text',
      });
    }
  }
  const sdk = await getSpreadsheets({ type: 'xlsx' });
  return new Blob([await sdk.write(createWorkbook([sheet]))]);
}

// A reviewed mapping independent of any AI provider.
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
