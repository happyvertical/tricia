import { lstatSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const MIN_TRANSFER_BYTES = 16 * 1024;
const DEFAULT_OUTPUT = fileURLToPath(new URL('../../dist/chatgpt/', import.meta.url));

export async function loadSpreadsheets() {
  const desktop = createRequire(new URL('../../apps/desktop/package.json', import.meta.url));
  const appShell = createRequire(desktop.resolve('@happyvertical/smrt-app-shell/manifest'));
  const spreadsheetsPath = appShell.resolve('@happyvertical/spreadsheets');
  return {
    spreadsheets: await import(pathToFileURL(spreadsheetsPath).href),
    zip: createRequire(spreadsheetsPath)('fflate'),
  };
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

export function previousUtcMonth(asOf) {
  const date = new Date(`${asOf}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(asOf) ||
    !Number.isFinite(date.getTime()) ||
    isoDate(date) !== asOf
  ) {
    throw new Error('--as-of must be a valid UTC date in YYYY-MM-DD format');
  }
  if (asOf < '1900-02-01') throw new Error('The previous month must use dates supported by Excel');

  date.setUTCDate(1);
  const endExclusive = isoDate(date);
  date.setUTCDate(0);
  const lastDay = isoDate(date);
  date.setUTCDate(1);
  return { start: isoDate(date), endExclusive, lastDay };
}

function setRow(sheet, row, values) {
  values.forEach((value, index) => {
    if (value === null) return;
    const cell =
      value instanceof Date
        ? { type: 'date', value, numberFormat: 'yyyy-mm-dd' }
        : {
            type: typeof value === 'number' ? 'number' : 'text',
            value,
          };
    sheet.cells.set(row, index + 1, cell);
  });
}

const SHIFT_NOTES = [
  'Set the bread mixer and folding benches before the opening shift. Check the first loaf after cooling and record any uneven crust in the shift book. Transfer the finished loaves to the front rack only after the labels and allergen cards are in place.',
  'Keep the cake decorating area separate from bread slicing. Check frosting consistency before filling the display tray. Cover the trays between batches, clean the bench after the final cake, and save the updated label layout for the next shift.',
  'Check the cooling rack and display case before closing. Move covered cake trays to the cold shelf and count clean bread baskets. Clean the mixer bowl and attachments, turn off the display lights, and leave the opening checklist on the counter.',
  'Check flour and packaging when setting up the bench, then rotate older stock forward. Keep an empty trolley by the oven for hot pans. During the handoff, confirm which trays are ready to cool and which still need inspection before display.',
];

function productionNotes(createSheet, start, lastDay) {
  // Operational notes provide realistic file content outside the two import sheets.
  const notes = createSheet('Production Notes');
  notes.state = 'hidden';
  notes.cells.set('A1', { type: 'text', value: 'Synthetic bakery shift handoff notes' });
  const days = Number(lastDay.slice(-2));
  for (let day = 1; day <= days; day += 1) {
    const date = `${start.slice(0, 7)}-${String(day).padStart(2, '0')}`;
    const opening = SHIFT_NOTES[day % SHIFT_NOTES.length];
    const closing = SHIFT_NOTES[(day + 1) % SHIFT_NOTES.length];
    notes.cells.set(3 * day, 1, { type: 'text', value: `${date} · ${opening}` });
    notes.cells.set(3 * day + 1, 1, { type: 'text', value: closing });
  }
  return notes;
}

async function buildFixture(asOf) {
  const { start, endExclusive, lastDay } = previousUtcMonth(asOf);
  const month = start.slice(0, 7);
  const { spreadsheets, zip } = await loadSpreadsheets();
  const { createSheet, createWorkbook, getSpreadsheets, parseFormula } = spreadsheets;
  const products = createSheet('Products');
  setRow(products, 1, ['Product Code', 'Product Name']);
  setRow(products, 2, ['BRD', 'Bread']);
  setRow(products, 3, ['CAK', 'Cake']);

  const sales = createSheet('Sales');
  setRow(sales, 1, ['Date', 'Product Code', 'Qty', 'Receipt']);
  setRow(sales, 2, [new Date(start), 'BRD', 2, 'R-101']);
  setRow(sales, 3, [new Date(`${month}-14`), 'CAK', 4, 'R-102']);
  setRow(sales, 4, [new Date(lastDay), 'BRD', 3, 'R-103']);
  setRow(sales, 5, ['Subtotal']);
  sales.cells.set('C5', { type: 'number', value: 9, formula: parseFormula('SUBTOTAL(9,C2:C4)') });

  const workbook = createWorkbook([products, sales, productionNotes(createSheet, start, lastDay)]);
  const xlsx = await getSpreadsheets({ type: 'xlsx' });
  const exported = await xlsx.write(workbook, { boldHeaderRow: true });
  // Store the OOXML parts without compression, with fixed ZIP timestamps for repeatable bytes.
  const bytes = zip.zipSync(zip.unzipSync(exported), { level: 0, mtime: new Date(2000, 0, 1) });
  if (bytes.length <= MIN_TRANSFER_BYTES) throw new Error('Bakery workbook must exceed 16 KiB');

  const expected = {
    fixtureVersion: 'bakery-v1',
    month: { timeZone: 'UTC', start, endExclusive },
    importReview: {
      quantityColumn: 'Sales!C1',
      quantityHeading: 'Qty',
      quantityInterpretation: 'units sold',
      skipSubtotal: { sheet: 'Sales', row: 5, quantity: 9 },
      skipSheets: ['Production Notes'],
    },
    original: {
      products: 2,
      salesLines: 3,
      units: 9,
      productsByUnits: [
        { name: 'Bread', units: 5 },
        { name: 'Cake', units: 4 },
      ],
    },
    browserAdd: { date: `${month}-21`, productCode: 'CAK', units: 2 },
    afterBrowserAdd: {
      products: 2,
      salesLines: 4,
      units: 11,
      productsByUnits: [
        { name: 'Cake', units: 6 },
        { name: 'Bread', units: 5 },
      ],
    },
  };
  return { stem: `bakery-v1-${month}`, bytes, expected };
}

async function main() {
  const { values } = parseArgs({
    options: {
      'as-of': { type: 'string', default: isoDate(new Date()) },
      'out-dir': { type: 'string', default: DEFAULT_OUTPUT },
    },
  });
  const { stem, bytes, expected } = await buildFixture(values['as-of']);
  const output = resolve(values['out-dir']);
  const workbookPath = resolve(output, `${stem}.xlsx`);
  const expectedPath = resolve(output, `${stem}.expected.json`);

  await mkdir(output, { recursive: true });
  for (const path of [workbookPath, expectedPath]) {
    if (lstatSync(path, { throwIfNoEntry: false }))
      throw new Error(`Output already exists: ${path}`);
  }
  await writeFile(workbookPath, bytes, { flag: 'wx' });
  await writeFile(expectedPath, `${JSON.stringify(expected, null, 2)}\n`, { flag: 'wx' });
  console.log(`${workbookPath}\n${expectedPath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
