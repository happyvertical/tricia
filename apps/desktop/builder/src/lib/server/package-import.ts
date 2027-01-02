// A workbook that fills the app's package models (products, stock, whatever
// the recipes turned on declare), from the import screens. The engine does
// the work (`engine/workbook-package-*.ts`); this is who asks, the upload,
// and what a refusal looks like to the browser.
//
// Nothing is kept on the server between the review and Apply: the browser
// sends the workbook and the mapping again with the fingerprint the person
// reviewed, and the engine refuses when they no longer give that plan. A
// mapping from the browser can only name operations this owner may run, and
// an Apply sent twice replays in the packages and adds nothing.
import { createHash } from 'node:crypto';
import { definePrompt, resolvePrompt } from '@happyvertical/smrt-prompts';
import { EngineError } from '../../engine/errors.ts';
import {
  applyWorkbookPackagePlan,
  planWorkbookPackageImport,
  validateWorkbookPackageMapping,
  type WorkbookPackageMapping,
  type PackageOperationInfo,
  WorkbookPackageError,
  WorkbookPackageRefusal,
  type WorkbookPackageReview,
} from '../../engine/index.ts';
import { comparable, filled, cellText } from '../../engine/workbook-tables.ts';
import { stockMapping, stockPreview } from './stock-mapping.ts';
import { getHost, getShellDb, shellProfile } from './host.ts';
import { HttpError, json } from './http.ts';
import { importSettings } from './import-settings.ts';
import { createImportAssistant } from './import-assistant.ts';
import {
  createWorkbookConsent,
  readUpload,
  readWorkbook,
} from './import-workflow.ts';
import { type Principal, principalFor } from './owner.ts';
import {
  MAX_PACKAGE_NOTE,
  PACKAGE_MAPPING_SYSTEM,
  packageMappingRequest,
  parsePackageMapping,
  workbookShape,
} from './package-import-proposal.ts';

/** The most a mapping may weigh, as JSON text. */
const MAX_MAPPING_BYTES = 200_000;
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024 + MAX_MAPPING_BYTES + 10_000;

/** What the person reviews before anything is written. */
export interface PackageImportReview {
  stockPreview?: ReturnType<typeof stockPreview>;
  /** Send it back with Apply: the plan that was reviewed. */
  fingerprint: string;
  /** How many saves the packages will be asked for. */
  runs: number;
  tables: (WorkbookPackageReview['tables'][number] & {
    steps: (WorkbookPackageReview['tables'][number]['steps'][number] & {
      inputs: { name: string; source: string; figure: boolean }[];
      unless?: string;
    })[];
  })[];
  /** Who may import the same workbook again and have nothing saved twice. */
  repeat: WorkbookPackageReview['repeat'];
  /** Whether what Apply saves can be taken back by the app. */
  undo: 'none';
}

/** A refusal the person can act on, with the worksheet rows it is about. */
export interface PackageImportRefusal {
  error: string;
  /**
   * `rows`: the sheet has to change, or the table's end or left-out rows.
   * `mapping`: the mapping is wrong. `refused`: a package refused a row and
   * nothing was saved. `stale`: review again. `waiting`: other changes to
   * the app are waiting. `nothing`: no table fits what the app keeps.
   */
  code: 'rows' | 'mapping' | 'refused' | 'stale' | 'waiting' | 'nothing';
  sheet?: string;
  rows?: number[];
  /** The table of the mapping the rows are refused in, by its key. */
  table?: string;
}

export interface PackageImportUpload {
  bytes: Uint8Array;
  /** Absent when requesting a new mapping. */
  mapping?: unknown;
  reviewed?: string;
  /** The person's own words about the workbook, for the assistant. */
  note?: string;
  consent?: string | null;
}

/** The workbook, its mapping and the reviewed fingerprint, from one form. */
export async function readPackageImportUpload(
  request: Request,
  needs: 'mapping' | 'note' | 'stock' = 'mapping',
): Promise<PackageImportUpload> {
  if (Number(request.headers.get('content-length')) > MAX_UPLOAD_BYTES)
    throw new HttpError(
      413,
      'This workbook is larger than 25 MB. Save a smaller workbook and try again.',
    );
  const data = await readUpload(request, MAX_UPLOAD_BYTES);
  const form = await new Response(new Uint8Array(data), {
    headers: { 'content-type': request.headers.get('content-type') ?? '' },
  })
    .formData()
    .catch(() => {
      throw new HttpError(400, 'Choose a workbook to import.');
    });
  const file = form.get('workbook');
  const text = form.get('mapping');
  const reviewed = form.get('reviewed');
  if (!(file instanceof Blob))
    throw new HttpError(400, 'Choose a workbook to import.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (needs === 'stock') return { bytes };
  if (needs === 'note') {
    const note = form.get('note');
    if (note !== null && typeof note !== 'string')
      throw new HttpError(400, 'Write the note as text.');
    if (note && note.length > MAX_PACKAGE_NOTE)
      throw new HttpError(400, 'Shorten the note to 500 characters.');
    const said = note?.trim();
    return {
      bytes,
      ...(said ? { note: said } : {}),
      consent: request.headers.get('x-workbook-consent'),
    };
  }
  if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_MAPPING_BYTES)
    throw new HttpError(400, 'Say which sheets and columns to read.');
  let mapping: unknown;
  try {
    mapping = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Say which sheets and columns to read.');
  }
  return {
    bytes,
    mapping,
    ...(typeof reviewed === 'string' && reviewed ? { reviewed } : {}),
  };
}

const refusedWorkbook = (
  error: WorkbookPackageError,
): PackageImportRefusal => ({
  error: error.message,
  code: error.code,
  ...(error.sheet ? { sheet: error.sheet } : {}),
  ...(error.rows.length ? { rows: error.rows } : {}),
  ...(error.table ? { table: error.table } : {}),
});

function refusal(error: unknown): Response | undefined {
  const answer = (body: PackageImportRefusal, status: number) =>
    json(body, status);
  if (error instanceof WorkbookPackageError)
    return answer(refusedWorkbook(error), 422);
  if (error instanceof WorkbookPackageRefusal)
    return answer(
      {
        error: error.message,
        code: 'refused',
        sheet: error.run.sheet,
        rows: error.run.rows.slice(0, 1),
      },
      422,
    );
  if (error instanceof EngineError && error.code === 'refused')
    return answer({ error: error.message, code: 'stale' }, 409);
  if (error instanceof EngineError && error.code === 'changes_waiting')
    return answer(
      {
        error:
          'Changes to this app are waiting. Apply or discard them, then import the workbook.',
        code: 'waiting',
      },
      409,
    );
  return undefined;
}

async function planned(
  owner: Principal,
  upload: PackageImportUpload,
): Promise<{
  book: Awaited<ReturnType<typeof readWorkbook>>;
  host: Awaited<ReturnType<typeof getHost>>;
}> {
  const { maxCells } = await importSettings(owner);
  return {
    book: await readWorkbook(upload.bytes, maxCells),
    host: await getHost(),
  };
}

const digest = (bytes: Uint8Array | string) =>
  createHash('sha256').update(bytes).digest('hex');

/** The package path handles complete package workbooks only. Never let a
 * proposal silently omit a populated sheet, a table or a source column. */
function checkCoverage(
  book: Awaited<ReturnType<typeof readWorkbook>>,
  mapping: WorkbookPackageMapping,
) {
  for (const sheet of book.sheets) {
    const tables = mapping.tables.filter((table) => table.sheet === sheet.name);
    const rows = [...sheet.cells.rows()].filter(([, cells]) =>
      [...cells.values()].some(filled),
    );
    if (!rows.length) continue;
    const missing = (row: number) => {
      throw new WorkbookPackageError(
        `Worksheet “${sheet.name}”, row ${row} is outside the proposed package tables. Separate plain lists and package records into different workbooks and try again.`,
        'mapping',
      );
    };
    if (!tables.length) missing(rows[0][0]);
    const headers = new Map(tables.map((table) => [table.headerRow, table]));
    const candidates = new Set(
      workbookShape({ ...book, sheets: [sheet] })[0].tables.map(
        (candidate) => candidate.headerRow,
      ),
    );
    // Follow the planner's boundaries. A lower table ends the whole table
    // above it if they share any column. Side-by-side tables stay active.
    let active: Map<number, string>[] = [];
    for (const [row, cells] of rows.sort(([a], [b]) => a - b)) {
      const table = headers.get(row);
      if (table) {
        const used = new Set(
          table.steps.flatMap((step) => [
            ...Object.values(step.input).flatMap((binding) =>
              'column' in binding ? [binding.column] : [],
            ),
            ...(step.unless ? [step.unless.column] : []),
            ...(step.each ?? []),
          ]),
        );
        const headings = new Map(
          Object.entries(table.columns).map(([key, heading]) => [
            comparable(heading),
            key,
          ]),
        );
        const columns = new Map<number, string>();
        const declared = new Set<number>();
        for (const [col, cell] of cells) {
          if (!filled(cell)) continue;
          const heading = comparable(cellText(cell));
          const key = headings.get(heading);
          if (!key) continue;
          declared.add(col);
          if (used.has(key) || table.unique?.includes(key))
            columns.set(col, heading);
        }
        active = active.filter(
          (above) => ![...declared].some((col) => above.has(col)),
        );
        active.push(columns);
      } else if (
        !active.length ||
        (candidates.has(row) &&
          !active.some(
            (columns) =>
              columns.size > 0 &&
              [...columns].every(([col, heading]) => {
                const cell = cells.get(col);
                return cell && comparable(cellText(cell)) === heading;
              }),
          ))
      ) {
        missing(row);
      }
      const unbound = [...cells].find(
        ([col, cell]) =>
          filled(cell) && !active.some((columns) => columns.has(col)),
      );
      if (unbound) {
        const heading = headers.has(row) ? cellText(unbound[1]) : undefined;
        throw new WorkbookPackageError(
          `Worksheet “${sheet.name}”, row ${row} has an unmapped column${heading ? ` “${heading}”` : ''}. Choose a workbook with only columns these operations can import.`,
          'mapping',
        );
      }
    }
  }
}

async function checked(
  owner: Principal,
  upload: PackageImportUpload,
  { host, book }: Awaited<ReturnType<typeof planned>>,
  input: unknown,
) {
  const principal = principalFor(owner, host.def);
  const operations = (await host.packageOperations(principal)).filter(
    importable,
  );
  const mapping = validateWorkbookPackageMapping(input, operations);
  if (
    upload.mapping === undefined &&
    mapping.tables.some(
      (table) => table.lastRow !== undefined || table.leaveOut?.length,
    )
  )
    throw new WorkbookPackageError(
      'Only the person reviewing the workbook can leave rows out.',
      'mapping',
    );
  const plan = planWorkbookPackageImport(book, mapping, operations);
  checkCoverage(book, mapping);
  if (!plan.runs.length)
    throw new WorkbookPackageError(
      'No package operations would run. Check the workbook and try again.',
      'mapping',
    );
  // Bind the review to the exact file, mapping and person, including rows
  // that never produce an operation. Keep the package replay keys stable.
  const fingerprint = digest(
    JSON.stringify([
      owner.tenantId,
      owner.id,
      digest(upload.bytes),
      mapping,
      plan.review,
      plan.fingerprint,
    ]),
  );
  const review: PackageImportReview = {
    fingerprint,
    runs: plan.runs.length,
    stockPreview: stockPreview(input, plan),
    tables: plan.review.tables.map((table, index) => {
      const source = mapping.tables[index];
      return {
        ...table,
        steps: table.steps.map((step, at) => {
          const { input, figures, unless } = source.steps[at];
          return {
            ...step,
            inputs: Object.entries(input).map(([name, binding]) => ({
              name,
              source:
                'column' in binding
                  ? source.columns[binding.column]
                  : 'value' in binding
                    ? JSON.stringify(binding.value)
                    : `${binding.step}.${binding.result}`,
              figure: figures?.includes(name) ?? false,
            })),
            ...(unless
              ? {
                  unless: `${source.columns[unless.column]} = ${JSON.stringify(unless.equals)}`,
                }
              : {}),
          };
        }),
      };
    }),
    repeat: plan.review.repeat,
    undo: 'none',
  };
  return { review, plan, principal };
}

/** What importing the workbook through the mapping would do. Writes nothing. */
export async function reviewPackageImport(
  owner: Principal,
  upload: PackageImportUpload,
): Promise<Response> {
  const source = await planned(owner, upload);
  try {
    const { review } = await checked(owner, upload, source, upload.mapping);
    return json(review);
  } catch (error) {
    const answered = refusal(error);
    if (answered) return answered;
    throw error;
  }
}

/** Import exactly the operations reviewed, as a single package transaction. */
export async function applyPackageImport(
  owner: Principal,
  upload: PackageImportUpload,
): Promise<Response> {
  if (!upload.reviewed)
    throw new HttpError(400, 'Review the rows before importing them.');
  const source = await planned(owner, upload);
  try {
    const { review, plan, principal } = await checked(
      owner,
      upload,
      source,
      upload.mapping,
    );
    if (review.fingerprint !== upload.reviewed)
      return json(
        {
          code: 'stale',
          error:
            'The workbook or the app changed after this review. Review the rows again.',
        },
        409,
      );
    const receipt = await applyWorkbookPackagePlan(
      {
        runAll: (steps) => source.host.packageOperationBatch(principal, steps),
      },
      plan,
    );
    return json({ status: 'imported', saved: receipt.ran });
  } catch (error) {
    const answered = refusal(error);
    if (answered) return answered;
    throw error;
  }
}

function importable(operation: PackageOperationInfo) {
  return (
    operation.effect === 'write' &&
    Object.hasOwn(operation.inputSchema.properties ?? {}, 'operationId')
  );
}

export async function packageImportOptions(owner: Principal) {
  if ((await shellProfile()) !== 'local')
    return { offered: false, stock: false };
  const host = await getHost();
  const operations = (
    await host.packageOperations(principalFor(owner, host.def))
  ).filter(importable);
  const stock = stockMapping.tables[0].steps.every((step) =>
    operations.some(
      ({ recipe, name }) => recipe === step.recipe && name === step.operation,
    ),
  );
  return { offered: operations.length > 0, stock };
}

/** Never fall back to a remote assistant when the local layout doesn't fit. */
export async function reviewOpeningStock(
  owner: Principal,
  upload: PackageImportUpload,
) {
  const source = await planned(owner, upload);
  try {
    const [table] = stockMapping.tables;
    const sheet = source.book.sheets.find((s) => s.name === table.sheet);
    const names = new Set<string>();
    for (const [row, cells] of sheet?.cells.rows() ?? []) {
      if (row !== table.headerRow) continue;
      for (const cell of cells.values()) {
        if (filled(cell)) names.add(comparable(cellText(cell)));
      }
      break;
    }
    if (
      !Object.values(table.columns).every((name) => names.has(comparable(name)))
    )
      throw new WorkbookPackageError(
        'Use a sheet named Stock with Code, Item and Quantity in the first row.',
        'mapping',
      );
    const { review } = await checked(owner, upload, source, stockMapping);
    return json({ mapping: stockMapping, review });
  } catch (error) {
    if (error instanceof WorkbookPackageError && error.code === 'rows')
      return json({ mapping: stockMapping, refusal: refusedWorkbook(error) });
    const answered = refusal(error);
    if (answered) return answered;
    throw error;
  }
}

/** How often a mapping the checks refuse goes back to the assistant. */
const PROPOSAL_TRIES = 3;
const PROPOSAL_TIMEOUT_MS = 120_000;
const PROPOSAL_MAX_TOKENS = 6000;

const packagePrompt = definePrompt({
  key: 'app-shell.import.package-mapping',
  ai: { profile: 'best' },
  template: '{instructions}\n{facts}',
  editable: { template: false, profile: false, model: false, params: false },
});

type MappingRunner = (input: {
  owner: Principal;
  system: string;
  user: string;
  signal: AbortSignal;
  maxTokens: number;
  expectedConnection: string;
}) => Promise<string | null>;
let ask: MappingRunner | undefined;
let testConnection: Parameters<typeof createWorkbookConsent>[0] | undefined;
const authorizeProposal = createWorkbookConsent(async (owner) => {
  if (testConnection) return testConnection(owner);
  const assistant = createImportAssistant({ db: await getShellDb() });
  await assistant.ready(owner);
  return assistant.connection(owner);
});

/** Tests: a scripted assistant. Production asks the owner's connected one. */
export function setPackageMappingRunner(
  runner: MappingRunner | undefined,
  connection?: typeof testConnection,
) {
  ask = runner;
  testConnection = connection;
  authorizeProposal.clear();
}

async function askAssistant(input: Parameters<MappingRunner>[0]) {
  const db = await getShellDb();
  const prompt = await resolvePrompt(packagePrompt.key, {
    db,
    tenantId: input.owner.tenantId,
    variables: { instructions: input.system, facts: input.user },
  });
  return createImportAssistant({ db })
    .plan(input.owner, {
      prompt,
      expectedConnection: input.expectedConnection,
      signal: input.signal,
      maxTokens: input.maxTokens,
    })
    .catch(() => null);
}

/**
 * Ask the assistant which columns fill which operation, check its answer as
 * any mapping is checked, and say what importing through it would do. A
 * mapping the checks refuse goes back to the assistant with the reason; rows
 * the workbook itself has wrong go to the person, with the mapping, so they
 * can end the table or leave a row out. Writes nothing.
 */
export async function proposePackageImport(
  owner: Principal,
  upload: PackageImportUpload,
): Promise<Response> {
  const source = await planned(owner, upload);
  const { book, host } = source;
  const principal = principalFor(owner, host.def);
  const operations = (await host.packageOperations(principal)).filter(
    importable,
  );
  if (!operations.length)
    throw new HttpError(409, 'This app keeps nothing a workbook can fill yet.');
  const shape = workbookShape(book);
  if (book.sheets.length > shape.length)
    throw new HttpError(
      422,
      'Split the workbook into files with at most 20 sheets each.',
    );
  const runner = ask ?? askAssistant;
  const expectedConnection = await authorizeProposal(
    owner,
    'package',
    [digest(upload.bytes), upload.note, operations],
    upload.consent,
  );
  if (!expectedConnection)
    throw new HttpError(
      409,
      'Connect your assistant in Settings before sending workbook context.',
    );
  let problem: { mapping: unknown; message: string } | undefined;
  for (let attempt = 1; ; attempt++) {
    const raw = await runner({
      owner,
      expectedConnection,
      system: PACKAGE_MAPPING_SYSTEM,
      user: packageMappingRequest(shape, operations, {
        ...(upload.note ? { note: upload.note } : {}),
        ...(problem ? { problem } : {}),
      }),
      signal: AbortSignal.timeout(PROPOSAL_TIMEOUT_MS),
      maxTokens: PROPOSAL_MAX_TOKENS,
    });
    if (raw === null)
      throw new HttpError(
        409,
        'Your assistant did not answer. Check it is connected in Settings → Assistant, then try again.',
      );
    let mapping: unknown;
    try {
      mapping = parsePackageMapping(raw);
      const tables = (mapping as { tables?: unknown }).tables;
      if (Array.isArray(tables) && tables.length === 0)
        return json(
          {
            error:
              'The assistant could not match every table to a package operation. Separate plain lists from package records. Past sales cannot be imported here.',
            code: 'nothing',
          },
          422,
        );
      const { review } = await checked(owner, upload, source, mapping);
      return json({ mapping, review });
    } catch (error) {
      if (!(error instanceof WorkbookPackageError)) throw error;
      if (error.code === 'rows')
        // The mapping stands; the person decides about the rows.
        return json({
          mapping,
          refusal: refusedWorkbook(error),
        });
      if (attempt >= PROPOSAL_TRIES)
        return json(
          {
            error:
              'The assistant could not map every table. Separate plain lists and package records or add a note explaining each sheet.',
            code: 'mapping',
          } satisfies PackageImportRefusal,
          422,
        );
      problem = { mapping, message: error.message };
    }
  }
}
