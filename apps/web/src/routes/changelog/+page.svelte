<script lang="ts">
  import { onMount } from 'svelte';
  import {
    fetchReleases,
    formatDate,
    parseNotes,
    RELEASES_URL,
    type Release,
  } from '../../lib/releases';

  let status = $state<'loading' | 'ready' | 'error'>('loading');
  let releases = $state<Release[]>([]);

  onMount(async () => {
    try {
      releases = (await fetchReleases()).versioned;
      status = 'ready';
    } catch {
      status = 'error';
    }
  });
</script>

<svelte:head>
  <title>Tricia changelog</title>
  <meta
    name="description"
    content="Release notes for Tricia, read from GitHub Releases."
  />
</svelte:head>

<main id="main" class="wrap page">
  <h1>Changelog</h1>

  <p>
    Release notes are read from <a href={RELEASES_URL}>GitHub Releases</a>, newest first. You can
    also follow them with the
    <a href="https://github.com/happyvertical/tricia/releases.atom">releases feed</a>.
  </p>

  {#if status === 'loading'}
    <p>Loading release notes from GitHub.</p>
    <noscript><p>Turn on JavaScript to read them here, or open the releases page.</p></noscript>
  {:else if status === 'error'}
    <p class="note">
      Could not reach GitHub just now. Read the notes on
      <a href={RELEASES_URL}>GitHub Releases</a>.
    </p>
  {:else if releases.length === 0}
    <p class="note">
      <strong>There are no release notes yet.</strong> Notes appear here, and on
      <a href={RELEASES_URL}>GitHub Releases</a>, when a versioned release is published after a
      signed build.
    </p>
  {:else}
    {#each releases as release (release.tag)}
      <section aria-labelledby={`r-${release.tag}`}>
        <h2 id={`r-${release.tag}`}>
          <a href={release.url}>{release.name}</a>
        </h2>
        <p class="meta">
          {formatDate(release.publishedAt)}{#if release.prerelease}
            · prerelease{/if}
        </p>
        {#each parseNotes(release.body) as block}
          {#if block.kind === 'heading'}
            <h3>{block.text}</h3>
          {:else if block.kind === 'list'}
            <ul>
              {#each block.items as item}
                <li>{item}</li>
              {/each}
            </ul>
          {:else}
            <p>{block.text}</p>
          {/if}
        {:else}
          <p>This release has no written notes. See the <a href={release.url}>release page</a>.</p>
        {/each}
      </section>
    {/each}
  {/if}
</main>

<style>
  .meta {
    color: var(--muted);
    margin-top: -0.5rem;
  }
</style>
