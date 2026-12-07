<script lang="ts">
  import { onMount } from 'svelte';
  import {
    buildDate,
    fetchReleases,
    formatBytes,
    formatDate,
    installerLabel,
    RELEASES_URL,
    type Release,
    versionOf,
  } from '../../lib/releases';

  let status = $state<'loading' | 'ready' | 'error'>('loading');
  let build = $state<Release | null>(null);
  let released = $state<Release | null>(null);

  onMount(async () => {
    try {
      const feed = await fetchReleases();
      build = feed.rolling;
      released = feed.versioned[0] ?? null;
      status = 'ready';
    } catch {
      status = 'error';
    }
  });

  const installers = $derived(
    (build?.assets ?? []).flatMap((a) => {
      const label = installerLabel(a.name);
      return label ? [{ ...a, label }] : [];
    }),
  );
  const version = $derived(build ? versionOf(build.assets) : null);
</script>

<svelte:head>
  <title>Download Tricia</title>
  <meta
    name="description"
    content="Download Tricia for macOS (Apple silicon) or Linux (x64) from GitHub Releases, or run the app shell Tricia is built on from source."
  />
</svelte:head>

<main id="main" class="wrap page">
  <h1>Download</h1>

  <p class="note">
    <strong>Desktop beta.</strong> Signed installers for macOS (Apple silicon) and Linux (x64) are
    published on <a href={RELEASES_URL}>GitHub Releases</a>. If that page lists no installers yet,
    the first signed build has not been published.
  </p>

  <h2 id="installers">Installers</h2>
  {#if status === 'loading'}
    <p>Checking GitHub Releases for the latest version.</p>
    <noscript><p>Turn on JavaScript to see the latest version here, or open the releases page.</p></noscript>
  {:else if status === 'error'}
    <p>Could not reach GitHub just now. Open the releases page to see the latest version.</p>
  {:else if build}
    <p>
      Latest signed build{#if version}: version {version}{/if}{#if formatDate(buildDate(build))},
        published {formatDate(buildDate(build))}{/if}. Installers are on one rolling GitHub
      prerelease whose files are replaced by each new build.
      {#if released}Notes for <a href={released.url}>{released.name}</a> are on the
        <a href="/changelog/">changelog</a>.{/if}
    </p>
    {#if installers.length}
      <ul>
        {#each installers as a (a.name)}
          <li>
            <a href={a.url}>{a.label}: {a.name}</a> ({formatBytes(a.size)}){#if a.digest}
              <br /><code>{a.digest}</code>{/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p>That build lists no installers. Open the releases page for its files.</p>
    {/if}
    <p>
      To update, download the newer installer from here and open it. The app tells you when a newer
      version exists.
    </p>
  {:else}
    <p>There has been no signed build yet. Until the first one, you can run the app shell from source.</p>
  {/if}
  <p><a class="button" href={RELEASES_URL}>All releases on GitHub</a></p>

  <h2 id="run">Run the app shell from source</h2>
  <p>
    Tricia is the <a href="https://github.com/happyvertical/smrt">smrt</a> app shell with its
    built-in assistant and workbook import, packaged as a desktop app. You can run the app shell
    from source today. You build it yourself, and that takes a while.
  </p>
  <p>You need Node 26, pnpm 11 and git. The commands below use smrt release 0.76.1.</p>

  <h3>Build</h3>
  <pre><code>git clone https://github.com/happyvertical/smrt
cd smrt
git checkout v0.76.1
pnpm install
pnpm turbo run build \
  --filter='@happyvertical/smrt-app-shell...' \
  --filter='@happyvertical/smrt-cli...' \
  --filter='@happyvertical/smrt-app-cli...'</code></pre>

  <h3>Set up and start</h3>
  <p>
    Choose a new, empty folder outside the checkout for your data, and make it private to you
    (<code>chmod 700</code>). Use the same <code>PORT</code> for setup and start.
  </p>
  <pre><code>cd packages/app-shell
export SMRT_DATA_DIR=/path/to/your/private/data-folder
export PORT=4796 HOST=127.0.0.1 ORIGIN=http://127.0.0.1:4796
node ../cli/bin/smrt.js app setup
node build</code></pre>
  <p>In a second terminal, with the same variables set, open the one-time setup link:</p>
  <pre><code>node ../cli/bin/smrt.js app open</code></pre>
  <p>
    The link works once, on this computer only. Do not share it. Create the owner and follow the
    welcome steps. The <a href="/docs/#start">getting started</a> page shows what you will see.
  </p>

  <h2 id="later">Later</h2>
  <p>
    Updating inside the app and Windows builds are not available yet. Optional cloud services are
    planned and not built.
  </p>
</main>
