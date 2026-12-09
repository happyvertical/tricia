<script lang="ts">
  import { onMount } from 'svelte';
  import {
    assetFor,
    detectPlatform,
    fetchRolling,
    formatBytes,
    PLATFORMS,
    RELEASES_URL,
    type Release,
    versionOf,
  } from '../../lib/releases';

  let build = $state<Release | null>(null);
  let mine = $state<string | null>(null);

  onMount(async () => {
    mine = detectPlatform(navigator.userAgent)?.id ?? null;
    try {
      build = await fetchRolling();
    } catch {
      // Buttons fall back to the releases page.
    }
  });

  const version = $derived(build ? versionOf(build.assets) : null);
  const rows = $derived(
    PLATFORMS.map((p) => ({ ...p, asset: assetFor(build, p) })).sort(
      (a, b) => Number(b.id === mine) - Number(a.id === mine),
    ),
  );
</script>

<svelte:head>
  <title>Download Tricia</title>
  <meta
    name="description"
    content="Download Tricia for macOS (Apple silicon) or Linux (x64), or build it from source."
  />
</svelte:head>

<main id="main" class="wrap page">
  <h1>Download</h1>

  <p class="note">
    <strong>Desktop beta.</strong> Expect rough edges.{#if version} Current build: {version}.{/if}
  </p>

  <ul class="downloads">
    {#each rows as p (p.id)}
      <li>
        <a
          class="button"
          class:primary={p.id === mine}
          href={p.asset?.url ?? RELEASES_URL}
          rel="noopener"
        >
          Download for {p.label}
        </a>
        <span class="detail">
          {p.detail}{#if p.asset?.size}, {formatBytes(p.asset.size)}{/if}
        </span>
      </li>
    {/each}
  </ul>
  <p>
    Open the file to install. Updating means downloading the newer file. Other files are on
    <a href={RELEASES_URL}>GitHub Releases</a>. Windows is coming.
  </p>

  <h2 id="run">Build from source</h2>
  <details>
    <summary>Show the steps</summary>
    <p>Needs Node 26, pnpm 11 and git.</p>
    <pre><code>git clone https://github.com/happyvertical/smrt
cd smrt && git checkout v0.76.1
pnpm install
pnpm turbo run build \
  --filter='@happyvertical/smrt-app-shell...' \
  --filter='@happyvertical/smrt-cli...' \
  --filter='@happyvertical/smrt-app-cli...'
cd packages/app-shell
export SMRT_DATA_DIR=/path/to/private/empty/folder
export PORT=4796 HOST=127.0.0.1 ORIGIN=http://127.0.0.1:4796
node ../cli/bin/smrt.js app setup
node build</code></pre>
    <p>
      Then run <code>node ../cli/bin/smrt.js app open</code> in a second terminal. Full guide:
      <a href="https://github.com/happyvertical/smrt#readme">smrt README</a>.
    </p>
  </details>
</main>

<style>
  .downloads {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 0.75rem;
  }
  .downloads li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
  }
  .detail {
    color: var(--muted, inherit);
    font-size: 0.95rem;
  }
  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--bg);
  }
  summary {
    cursor: pointer;
    font-weight: 600;
    margin-bottom: 0.75rem;
  }
</style>
