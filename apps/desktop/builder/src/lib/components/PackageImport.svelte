<script lang="ts">
/**
 * PackageImport - fill what the app's packages keep (products, stock counts,
 * whatever they offer) from a workbook. A local layout or the assistant
 * proposes how to read it. The person reviews the plan and Save writes all or
 * none. The workbook and its mapping stay in this page until Save: nothing
 * is kept on the server in between.
 */
import { useI18n as useShellI18n } from '@happyvertical/smrt-ui/i18n';
import { M as ShellM } from '../../i18n/messages.js';
import { IMPORT_MAX_BYTES } from '../import-limits.ts';
import { submitWorkbookRequest } from '../ui/import.ts';
import {
  endTableAbove,
  leaveRowOut,
  type PackageImportRefusal,
  type PackageImportReview,
  type PackageMapping,
} from '../ui/package-import.ts';

let {
  onsaved,
  stock = false,
  locked = $bindable(false),
}: { onsaved?: () => void; stock?: boolean; locked?: boolean } = $props();
const shellI18n = useShellI18n();
const shellT = shellI18n.t;
const number = $derived(new Intl.NumberFormat(shellI18n.locale));
const titleId = $props.id();
const quantity = $derived(new Intl.NumberFormat(shellI18n.locale, {
  maximumSignificantDigits: 21,
}));

let file = $state<File>();
let note = $state('');
let mapping = $state<PackageMapping>();
let review = $state<PackageImportReview>();
let refusal = $state<PackageImportRefusal>();
let error = $state('');
let busy = $state<'proposing' | 'checking' | 'saving'>();
let saved = $state(false);

// Keep the active file and plan intact until the person explicitly clears it.
$effect(() => {
  locked = !!(busy || review || refusal);
  return () => {
    locked = false;
  };
});

const reasons: Record<string, keyof typeof ShellM> = {
  repeated_headings: 'app_shell.package_import.reason_repeated_headings',
  total: 'app_shell.package_import.reason_total',
  note: 'app_shell.package_import.reason_note',
  named: 'app_shell.package_import.reason_named',
  other_table: 'app_shell.package_import.reason_other_table',
  after_last_row: 'app_shell.package_import.reason_after_last_row',
};
// Of two rows that disagree, the last is always the refused table's own.
const refusedRow = $derived(
  refusal?.code === 'rows' ? refusal.rows?.at(-1) : undefined,
);
const canEnd = $derived(
  mapping && refusedRow !== undefined
    ? endTableAbove(mapping, refusal?.table, refusedRow)
    : undefined,
);
const canLeave = $derived(
  mapping && refusedRow !== undefined
    ? leaveRowOut(mapping, refusal?.table, refusedRow)
    : undefined,
);

async function send(
  step: 'stock' | 'propose' | 'review' | 'apply',
  fields: Record<string, string>,
): Promise<{ ok: boolean; body: Record<string, unknown> }> {
  const form = new FormData();
  form.set('workbook', file as File);
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  const url = `/api/shell/import/packages/${step}`;
  const request = { method: 'POST', body: form };
  const response = step === 'propose'
    ? await submitWorkbookRequest(url, request)
    : await fetch(url, request);
  if (!response) return { ok: false, body: { cancelled: true } };
  const body = await response.json();
  if (response.ok && step === 'apply' && body.status !== 'imported')
    throw new Error('Missing import receipt');
  return { ok: response.ok, body };
}

/** Run one step; a refusal the server names is shown, anything else is a failure. */
async function run(what: NonNullable<typeof busy>, work: () => Promise<void>) {
  if (busy || !file) return;
  busy = what;
  error = '';
  try {
    await work();
  } catch {
    error = shellT(ShellM[what === 'saving'
      ? 'app_shell.package_import.retry_save'
      : 'app_shell.package_import.failed']);
  } finally {
    busy = undefined;
  }
}

function refused(body: Record<string, unknown>) {
  review = undefined;
  refusal = undefined;
  if (typeof body.code === 'string' && typeof body.error === 'string')
    refusal = body as unknown as PackageImportRefusal;
  else
    error =
      typeof body.error === 'string'
        ? body.error
        : shellT(ShellM['app_shell.package_import.failed']);
}

const propose = (step: 'stock' | 'propose') =>
  run(step === 'stock' ? 'checking' : 'proposing', async () => {
    mapping = review = refusal = undefined;
    saved = false;
    const { ok, body } = await send(
      step,
      step === 'propose' && note.trim() ? { note } : {},
    );
    if (body.cancelled) return;
    if (!ok) return refused(body);
    mapping = body.mapping as PackageMapping;
    if (body.refusal) refusal = body.refusal as PackageImportRefusal;
    else review = body.review as PackageImportReview;
  });

const check = (next: PackageMapping) =>
  run('checking', async () => {
    const { ok, body } = await send('review', {
      mapping: JSON.stringify(next),
    });
    mapping = next;
    if (!ok) return refused(body);
    refusal = undefined;
    review = body as unknown as PackageImportReview;
  });

const save = () =>
  run('saving', async () => {
    if (!mapping || !review) return;
    const { ok, body } = await send('apply', {
      mapping: JSON.stringify(mapping),
      reviewed: review.fingerprint,
    });
    if (!ok) {
      if (typeof body.code === 'string' && ['stale', 'waiting', 'refused', 'rows', 'mapping'].includes(body.code))
        return refused(body);
      error = shellT(ShellM['app_shell.package_import.retry_save']);
      return;
    }
    saved = true;
    review = mapping = undefined;
    onsaved?.();
  });

function choose(next: File | undefined) {
  file = undefined;
  mapping = review = refusal = undefined;
  error = '';
  saved = false;
  if (!next) return;
  if (!next.name.toLowerCase().endsWith('.xlsx'))
    error = shellT(ShellM['app_shell.page.choose_an_excel_workbook_saved_as_xlsx']);
  else if (next.size > IMPORT_MAX_BYTES)
    error = shellT(ShellM['app_shell.page.this_workbook_is_larger_than_25_mb_save_a_smaller_workbook_and_try_again']);
  else file = next;
}
</script>

<section class="smrt-app-shell__card package-import" data-smrt-component="AppShellPackageImport" data-smrt-part="panel" aria-labelledby="{titleId}-title">
  <h2 id="{titleId}-title">{shellT(ShellM[review
    ? 'app_shell.package_import.review_title'
    : 'app_shell.package_import.title'])}</h2>
  {#if error}<p class="smrt-app-shell__alert smrt-app-shell__alert-warn" role="alert">{error}</p>{/if}
  {#if saved}<p role="status">{shellT(ShellM['app_shell.package_import.saved'])}</p>{/if}
  {#if !review && !refusal}
    <p>{shellT(ShellM['app_shell.package_import.intro'])}</p>
    <div class="field">
      <label for="{titleId}-file">{shellT(ShellM['app_shell.package_import.choose'])}</label>
      <input id="{titleId}-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={!!busy} onchange={(event) => choose(event.currentTarget.files?.[0])} />
    </div>
    <div class="paths">
      {#if stock}
        <section class="path" aria-labelledby="{titleId}-offline">
          <h3 id="{titleId}-offline">{shellT(ShellM['app_shell.package_import.offline'])}</h3>
          <p>{shellT(ShellM['app_shell.package_import.stock_layout'])}</p>
          <button type="button" class="smrt-app-shell__btn smrt-app-shell__btn-primary" disabled={!file || !!busy} onclick={() => propose('stock')}>{shellT(ShellM['app_shell.package_import.stock_review'])}</button>
        </section>
      {/if}
      <section class="path" aria-labelledby="{titleId}-assistant">
        <h3 id="{titleId}-assistant">{shellT(ShellM['app_shell.package_import.assistant'])}</h3>
        <p>{shellT(ShellM['app_shell.package_import.disclosure'])}</p>
        <div class="field">
          <label for="{titleId}-note">{shellT(ShellM['app_shell.package_import.note_label'])}</label>
          <textarea id="{titleId}-note" bind:value={note} maxlength="500" rows="2" disabled={!!busy}></textarea>
        </div>
        <div class="smrt-app-shell__actions">
          <button type="button" class="smrt-app-shell__btn" class:smrt-app-shell__btn-primary={!stock} disabled={!file || !!busy} onclick={() => propose('propose')}>{shellT(ShellM['app_shell.package_import.suggest'])}</button>
          <a href="/settings/assistant">{shellT(ShellM['app_shell.page.assistant_settings_label'])}</a>
        </div>
      </section>
    </div>
  {/if}
  {#if busy === 'proposing'}<p role="status">{shellT(ShellM['app_shell.package_import.working'])}</p>{/if}
  {#if busy === 'checking'}<p role="status">{shellT(ShellM['app_shell.package_import.checking'])}</p>{/if}
  {#if refusal}
    <p class="smrt-app-shell__alert smrt-app-shell__alert-warn" role="alert" data-smrt-part="status">{refusal.error}</p>
    <div class="smrt-app-shell__actions">
      {#if mapping && (refusal.code === 'stale' || refusal.code === 'waiting')}
        <button type="button" class="smrt-app-shell__btn" disabled={!!busy} onclick={() => mapping && check(mapping)}>{shellT(ShellM['app_shell.package_import.review_again'])}</button>
      {/if}
      {#if canEnd}<button type="button" class="smrt-app-shell__btn" disabled={!!busy} onclick={() => check(canEnd)}>{shellT(ShellM['app_shell.package_import.end_above'], { row: number.format(refusedRow ?? 0) })}</button>{/if}
      {#if canLeave}<button type="button" class="smrt-app-shell__btn" disabled={!!busy} onclick={() => check(canLeave)}>{shellT(ShellM['app_shell.package_import.leave_out'], { row: number.format(refusedRow ?? 0) })}</button>{/if}
      <button type="button" class="smrt-app-shell__btn" disabled={!!busy} onclick={() => choose(undefined)}>{shellT(ShellM['app_shell.package_import.start_again'])}</button>
    </div>
  {/if}
  {#if review}
    {@const preview = review.stockPreview}
    <p>{file?.name}</p>
    {#if preview}
      <p class="stock-location">{shellT(ShellM['app_shell.package_import.location'], { location: preview.location })}</p>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scrolling of the stock preview) -->
      <div class="stock-preview" role="region" aria-labelledby="{titleId}-preview" tabindex="0">
        <table>
          <caption id="{titleId}-preview">
            {shellT(ShellM[preview.items.length < preview.totalItems
              ? 'app_shell.package_import.preview_partial'
              : 'app_shell.package_import.preview_all'], {
                shown: number.format(preview.items.length),
                total: number.format(preview.totalItems),
              })}
          </caption>
          <thead>
            <tr>
              <th scope="col">{shellT(ShellM['app_shell.package_import.product'])}</th>
              <th scope="col">{shellT(ShellM['app_shell.package_import.quantity'])}</th>
            </tr>
          </thead>
          <tbody>
            {#each preview.items as item}
              <tr>
                <th scope="row">{item.name}<small>{item.code}</small></th>
                <td>{quantity.format(item.quantity)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
    {#each review.tables as table (table.key)}
      <div data-smrt-part="item">
        <p>{shellT(ShellM['app_shell.package_import.table'], { sheet: table.sheet, rows: number.format(table.rows), row: number.format(table.headerRow) })}
          {#if table.total}{shellT(ShellM['app_shell.package_import.total'], { heading: table.total.heading, sum: quantity.format(table.total.sum) })}{/if}</p>
        {#snippet operations()}
          <ul>
            {#each table.steps as step (step.key)}
              <li>{shellT(ShellM[step.skipped ? 'app_shell.package_import.step_skipped' : 'app_shell.package_import.step'], { description: step.description, runs: number.format(step.runs), skipped: number.format(step.skipped) })}
                <div>{step.operation}</div>
                <ul>
                  {#each step.inputs as input (input.name)}
                    <li>{input.name} ← {input.source} ({shellT(ShellM[input.figure ? 'app_shell.package_import.figure' : 'app_shell.package_import.identity'])})</li>
                  {/each}
                  {#if step.unless}<li>{shellT(ShellM['app_shell.package_import.skip_when'], { condition: step.unless })}</li>{/if}
                </ul>
              </li>
            {/each}
          </ul>
        {/snippet}
        {#if table.leftOut.length}
          <ul>
            {#each table.leftOut as rows (rows.from)}
              <li>{shellT(ShellM[rows.from === rows.to ? 'app_shell.package_import.left_out_one' : 'app_shell.package_import.left_out_range'], { from: number.format(rows.from), to: number.format(rows.to), reason: reasons[rows.reason] ? shellT(ShellM[reasons[rows.reason]]) : rows.reason })}{#if rows.text} <span>{rows.text}</span>{/if}</li>
            {/each}
          </ul>
        {/if}
        {#if preview}
          <details>
            <summary>{shellT(ShellM['app_shell.package_import.details'])}</summary>
            {@render operations()}
          </details>
        {:else}
          {@render operations()}
        {/if}
      </div>
    {/each}
    <p data-smrt-part="description"><strong>{shellT(ShellM['app_shell.package_import.no_undo'])}</strong></p>
    {#if review.repeat === 'same_person'}<p data-smrt-part="description">{shellT(ShellM['app_shell.package_import.repeat_same_person'])}</p>{/if}
    <div class="smrt-app-shell__actions">
      <button type="button" class="smrt-app-shell__btn smrt-app-shell__btn-primary" disabled={!!busy} onclick={save}>{shellT(ShellM[busy === 'saving' ? 'app_shell.package_import.saving' : 'app_shell.package_import.apply'])}</button>
      <button type="button" class="smrt-app-shell__btn" disabled={!!busy} onclick={() => choose(undefined)}>{shellT(ShellM['app_shell.package_import.start_again'])}</button>
    </div>
  {/if}
</section>

<style>
@layer smrt.reset, smrt.structure, smrt.theme;
@layer smrt.structure {
  .package-import,
  .path,
  .field {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--smrt-spacing-3, 0.75rem);
    overflow-wrap: anywhere;
  }
  .package-import h2,
  .package-import h3,
  .package-import p {
    margin: 0;
  }
  .field {
    gap: var(--smrt-spacing-2, 0.5rem);
  }
  .paths {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 21rem), 1fr));
    gap: var(--smrt-spacing-4, 1rem);
  }
  .path {
    align-content: start;
    justify-items: start;
    padding: var(--smrt-spacing-4, 1rem);
  }
  .path .field {
    inline-size: 100%;
  }
  .package-import input,
  .package-import textarea,
  .package-import button {
    max-inline-size: 100%;
    min-inline-size: 0;
    font: inherit;
  }
  .package-import button {
    white-space: normal;
    block-size: auto;
    min-block-size: 2.5rem;
  }
  .package-import textarea {
    box-sizing: border-box;
    inline-size: 100%;
    padding: var(--smrt-spacing-2, 0.5rem);
    resize: vertical;
  }
  .stock-preview {
    overflow: auto;
    max-block-size: 18rem;
  }
  .stock-preview table {
    border-collapse: collapse;
    inline-size: 100%;
    table-layout: fixed;
    text-align: start;
  }
  .stock-preview caption {
    text-align: start;
    padding-block-end: var(--smrt-spacing-2, 0.5rem);
  }
  .stock-preview th,
  .stock-preview td {
    padding-block: var(--smrt-spacing-2, 0.5rem);
    text-align: start;
    vertical-align: top;
  }
  .stock-preview th:last-child,
  .stock-preview td {
    text-align: end;
    inline-size: 36%;
  }
  .stock-preview small {
    display: block;
  }
  .package-import summary {
    padding-block: var(--smrt-spacing-2, 0.5rem);
    cursor: pointer;
  }
  .package-import ul {
    padding-inline-start: var(--smrt-spacing-5, 1.25rem);
  }
}
@layer smrt.theme {
  .path {
    border: var(--smrt-hairline);
    border-radius: var(--smrt-radius-medium);
    background: var(--smrt-color-surface-container-low);
  }
  .stock-location,
  .stock-preview th,
  .package-import summary {
    font-weight: var(--smrt-typography-weight-semibold);
  }
  .stock-preview small,
  .stock-preview caption {
    color: var(--smrt-color-on-surface-variant);
    font-weight: var(--smrt-typography-weight-normal);
  }
  .stock-preview th,
  .stock-preview td {
    border-block-end: var(--smrt-hairline);
  }
  .field label {
    font-weight: var(--smrt-typography-weight-semibold);
  }
  .package-import textarea {
    color: inherit;
    background: var(--smrt-surface-control);
    border: var(--smrt-hairline-strong);
    border-radius: var(--smrt-control-radius);
  }
}
</style>
