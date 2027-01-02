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
