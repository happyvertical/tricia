<script lang="ts">
  import { onMount } from 'svelte';
  import { detectPlatform, downloadUrl, PLATFORMS, RELEASES_URL } from '../../lib/releases';

  let mine = $state<string | null>(null);
  onMount(() => {
    mine = detectPlatform(navigator.userAgent)?.id ?? null;
  });

  const rows = $derived(
    [...PLATFORMS].sort((a, b) => Number(b.id === mine) - Number(a.id === mine)),
  );
</script>

<svelte:head>
  <title>Download Tricia</title>
  <meta
    name="description"
    content="Download Tricia for macOS (Apple silicon), Windows (x64) or Linux (x64), or build it from source."
  />
</svelte:head>

<main id="main" class="wrap page">
  <h1>Download</h1>

  <p class="note">
    <strong>Desktop beta.</strong> Expect rough edges.
  </p>

  <ul class="downloads">
    {#each rows as p (p.id)}
      <li>
        <a
          class="button"
          class:primary={p.id === mine}
          href={downloadUrl(p)}
          rel="noopener"
        >
          Download for {p.label}
        </a>
        <span class="detail">
          {p.detail}
        </span>
      </li>
    {/each}
  </ul>
  <p>
    Open the file to install. Updating means downloading the newer file. Other files are on
    <a href={RELEASES_URL}>GitHub Releases</a>.
  </p>

  <h2 id="run">Build from source</h2>
  <details>
    <summary>Show the steps</summary>
    <p>On macOS or Linux, use Node 26, pnpm 11 and Git.</p>
    <pre><code>git clone https://github.com/happyvertical/tricia
cd tricia
node apps/desktop/dev.mjs start
node apps/desktop/dev.mjs open</code></pre>
    <p>
      Stop the development server with <code>node apps/desktop/dev.mjs stop</code>.
      See the <a href="https://github.com/happyvertical/tricia/tree/main/apps/desktop">desktop guide</a>
      for installer builds.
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
  summary {
    cursor: pointer;
    font-weight: 600;
    margin-bottom: 0.75rem;
  }
</style>
