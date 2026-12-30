import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadSpreadsheets, previousUtcMonth } from './bakery.mjs';

const cli = fileURLToPath(new URL('./bakery.mjs', import.meta.url));

async function tempOutput(t) {
  const output = await mkdtemp(join(tmpdir(), 'tricia-bakery-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  return output;
}

function generate(output, asOf, tz) {
  return spawnSync(process.execPath, [cli, '--out-dir', output, '--as-of', asOf], {
    encoding: 'utf8',
    env: { ...process.env, TZ: tz },
  });
}

test('finds the previous complete UTC calendar month across year and leap boundaries', () => {
  assert.deepEqual(previousUtcMonth('2027-01-01'), {
    start: '2026-12-01',
    endExclusive: '2027-01-01',
    lastDay: '2026-12-31',
  });
  assert.deepEqual(previousUtcMonth('2024-03-31'), {
    start: '2024-02-01',
    endExclusive: '2024-03-01',
    lastDay: '2024-02-29',
  });
  assert.deepEqual(previousUtcMonth('2025-03-01'), {
    start: '2025-02-01',
    endExclusive: '2025-03-01',
    lastDay: '2025-02-28',
  });
  for (const invalid of ['2025-02-29', '2024-2-01', '2024-03-01T00:00:00Z', '1900-01-30']) {
    assert.throws(() => previousUtcMonth(invalid));
  }
});

test('generates a reproducible XLSX above 16 KiB with the agreed bakery data', async (t) => {
  const output = await tempOutput(t);
  const secondOutput = await tempOutput(t);
  const first = generate(output, '2025-03-01', 'America/Vancouver');
  const second = generate(secondOutput, '2025-03-30', 'Pacific/Auckland');
  assert.equal(first.status, 0, first.stderr);
  assert.equal(second.status, 0, second.stderr);

  const workbookName = 'bakery-v1-2025-02.xlsx';
  const expectedName = 'bakery-v1-2025-02.expected.json';
  const bytes = await readFile(join(output, workbookName));
  const expectedJson = await readFile(join(output, expectedName), 'utf8');
  assert.ok(bytes.length > 16 * 1024);
  assert.deepEqual(bytes, await readFile(join(secondOutput, workbookName)));
  assert.equal(expectedJson, await readFile(join(secondOutput, expectedName), 'utf8'));

  const { spreadsheets } = await loadSpreadsheets();
  const xlsx = await spreadsheets.getSpreadsheets({ type: 'xlsx' });
  const { sheets } = await xlsx.read(bytes);
  assert.deepEqual(
    sheets.map(({ name, state }) => [name, state]),
    [
      ['Products', 'visible'],
      ['Sales', 'visible'],
      ['Production Notes', 'hidden'],
    ],
  );
  const [products, sales] = sheets;
  const rows = (sheet) =>
    Array.from(sheet.cells.rows(), ([, cells]) => Array.from(cells.values(), (cell) => cell.value));
  assert.deepEqual(rows(products), [
    ['Product Code', 'Product Name'],
    ['BRD', 'Bread'],
    ['CAK', 'Cake'],
  ]);
  assert.deepEqual(rows(sales), [
    ['Date', 'Product Code', 'Qty', 'Receipt'],
    [new Date('2025-02-01'), 'BRD', 2, 'R-101'],
    [new Date('2025-02-14'), 'CAK', 4, 'R-102'],
    [new Date('2025-02-28'), 'BRD', 3, 'R-103'],
    ['Subtotal', 9],
  ]);
  assert.equal(sales.cells.get('C5').formula.text, 'SUBTOTAL(9,C2:C4)');

  const expected = JSON.parse(expectedJson);
  assert.deepEqual(expected.month, {
    timeZone: 'UTC',
    start: '2025-02-01',
    endExclusive: '2025-03-01',
  });
  assert.deepEqual(expected.importReview, {
    quantityColumn: 'Sales!C1',
    quantityHeading: 'Qty',
    quantityInterpretation: 'units sold',
    skipSubtotal: { sheet: 'Sales', row: 5, quantity: 9 },
    skipSheets: ['Production Notes'],
  });
  assert.deepEqual(expected.original, {
    products: 2,
    salesLines: 3,
    units: 9,
    productsByUnits: [
      { name: 'Bread', units: 5 },
      { name: 'Cake', units: 4 },
    ],
  });
  assert.deepEqual(expected.browserAdd, { date: '2025-02-21', productCode: 'CAK', units: 2 });
  assert.deepEqual(expected.afterBrowserAdd, {
    products: 2,
    salesLines: 4,
    units: 11,
    productsByUnits: [
      { name: 'Cake', units: 6 },
      { name: 'Bread', units: 5 },
    ],
  });
});

test('leaves existing files untouched when the output name is occupied', async (t) => {
  const output = await tempOutput(t);
  const expectedName = 'bakery-v1-2026-11.expected.json';
  const expectedPath = join(output, expectedName);
  await writeFile(expectedPath, 'existing file');

  const result = generate(output, '2026-12-30', 'UTC');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Output already exists/);
  assert.deepEqual(await readdir(output), [expectedName]);
  assert.equal(await readFile(expectedPath, 'utf8'), 'existing file');
});
