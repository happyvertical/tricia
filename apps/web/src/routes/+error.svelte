<script lang="ts">
  import { page } from '$app/state';

  const status = $derived(page.status);
  const heading = $derived(status === 404 ? 'That page does not exist' : 'Something went wrong');
  const message = $derived(
    status === 404
      ? 'The address may be mistyped, or the page may have moved.'
      : 'The site hit an unexpected problem. Please try again in a moment.',
  );
</script>

<svelte:head>
  <title>{status === 404 ? 'Page not found' : 'Error'} · Tricia</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main id="main" class="page">
  <div class="wrap">
    <p class="code">Error {status}</p>
    <h1>{heading}</h1>
    <p>{message}</p>
    <p class="links">
      <a class="button" href="/">Home</a>
      <a class="button" href="/docs/">Documentation</a>
      <a class="button" href="/download/">Download</a>
    </p>
  </div>
</main>

<style>
  .code {
    margin: 0 0 0.5rem;
    color: var(--muted);
    font-family: var(--mono);
    font-size: 0.95rem;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 1.5rem;
  }
</style>
