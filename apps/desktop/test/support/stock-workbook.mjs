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
