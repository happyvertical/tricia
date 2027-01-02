<script lang="ts">
import { useI18n } from '@happyvertical/smrt-ui/i18n';
import { M } from '../../i18n/messages.js';
import { api, ApiError } from '../ui/api.ts';
import type { MarketStockSettings, MarketStockSetup } from '../ui/market-stock.ts';

let { setup }: { setup: MarketStockSetup } = $props();
const t = useI18n().t;
let busy = $state(false);
let approvedSettings = $state<MarketStockSettings | null>(null);
let saved = $state(false);
let error = $state<string | null>(null);
const current = $derived(approvedSettings ?? setup.settings);
const products = $derived(setup.products.filter(
  (p) => p.active || Object.hasOwn(current?.skuUnits ?? {}, p.skuId),
));

async function save(event: SubmitEvent) {
  event.preventDefault();
  if (busy || setup.waiting) return;
  const fields = new FormData(event.currentTarget as HTMLFormElement);
  const skuUnits = Object.fromEntries(products.flatMap(({ skuId }) => {
    const unit = String(fields.get(skuId) ?? '').trim();
    return unit ? [[skuId, unit]] : [];
  }));
  saved = false;
  error = null;
  if (!Object.keys(skuUnits).length) {
    error = M['app_shell.market_stock.choose_unit'];
    return;
  }
  busy = true;
  try {
    const { data } = await api<{ settings: MarketStockSettings }>('/api/shell/market-stock', {
      method: 'POST',
      target: null,
      body: { locationId: fields.get('locationId'), skuUnits },
    });
    approvedSettings = data.settings;
    saved = true;
  } catch (cause) {
    error = cause instanceof ApiError && cause.code === 'changes_waiting'
      ? M['app_shell.market_stock.waiting']
      : M['app_shell.market_stock.failed'];
  } finally {
    busy = false;
  }
}
</script>

<details open={!setup.settings}>
  <summary>{t(M['app_shell.market_stock.title'])}</summary>
  {#if setup.waiting}
    <p>{t(M['app_shell.market_stock.waiting'])}</p>
  {:else if !setup.locations.length || !products.length}
    <p>{t(M['app_shell.market_stock.missing'])}</p>
  {:else}
    <p>{t(M['app_shell.market_stock.explanation'])}</p>
    <form onsubmit={save} oninput={() => { saved = false; error = null; }}>
      <label>
        {t(M['app_shell.market_stock.location'])}
        <select name="locationId" required disabled={busy} value={current?.locationId ?? ''}>
          <option value="">{t(M['app_shell.market_stock.select'])}</option>
          {#each setup.locations as location (location.id)}
            <option value={location.id}>{location.name}</option>
          {/each}
        </select>
      </label>
      {#each products as product (product.skuId)}
        <label>
          <span>{product.name} · {product.code || product.skuId}
            {#if !product.active} ({t(M['app_shell.market_stock.hidden'])}){/if}
          </span>
          <input name={product.skuId} disabled={busy} readonly={!product.active}
            required={!!current?.skuUnits[product.skuId]}
            value={current?.skuUnits[product.skuId] ?? ''}
            placeholder={t(M['app_shell.market_stock.unit'])} />
        </label>
      {/each}
      <button class="smrt-app-shell__btn smrt-app-shell__btn-primary" disabled={busy}>
        {t(M['app_shell.market_stock.approve'])}
      </button>
      {#if error}<p role="alert">{t(error)}</p>{/if}
      {#if saved}<p role="status">{t(M['app_shell.market_stock.saved'])}</p>{/if}
    </form>
  {/if}
</details>

<style>
@layer smrt.reset, smrt.structure, smrt.theme;
@layer smrt.structure {
  details {
    margin-block-end: var(--smrt-spacing-lg);
  }
  summary {
    cursor: pointer;
    font-size: var(--smrt-typography-title-medium-size);
  }
  form, label {
    display: grid;
    gap: var(--smrt-spacing-sm);
    overflow-wrap: anywhere;
  }
  form {
    max-inline-size: 32rem;
  }
  input, select {
    min-inline-size: 0;
    min-block-size: var(--smrt-touch-target-min);
    padding-inline: var(--smrt-spacing-sm);
  }
}
@layer smrt.theme {
  input, select {
    color: var(--smrt-color-on-surface);
    background: var(--smrt-color-surface);
    border: var(--smrt-hairline);
  }
}
</style>
