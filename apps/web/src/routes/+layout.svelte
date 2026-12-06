<script lang="ts">
  import '../app.css';
  import { enableAnalytics } from '@happyvertical/smrt-product-kit/analytics';
  import { untrack } from 'svelte';
  import { dev } from '$app/env';
  import * as publicEnv from '$app/env/public';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import type { LayoutProps } from './$types';

  let { data, children }: LayoutProps = $props();

  const repo = 'https://github.com/happyvertical/tricia';

  enableAnalytics({
    env: { ...publicEnv, ...untrack(() => data.analytics) },
    afterNavigate,
    routeId: () => page.route.id,
    development: dev,
  });
</script>

<a class="skip" href="#main">Skip to content</a>

<header class="top">
  <div class="wrap bar">
    <a class="mark" href="/">Tricia</a>
    <nav aria-label="Site">
      <a href="/download/">Download</a>
      <a href="/docs/">Documentation</a>
      <a href="/docs/#privacy">Privacy</a>
      <a href={repo}>Source on GitHub</a>
    </nav>
  </div>
</header>

{@render children()}

<footer class="foot">
  <div class="wrap">
    <p>
      Tricia by HappyVertical. No sign-up required; site analytics use no cookies and desktop error
      reports are off until you opt in. <a href="/docs/#privacy">Privacy details</a>.
    </p>
  </div>
</footer>

<style>
  .skip {
    position: absolute;
    left: 1rem;
    top: -4rem;
    background: var(--ink);
    color: var(--bg);
    padding: 0.5rem 0.9rem;
    z-index: 10;
  }
  .skip:focus {
    top: 0.5rem;
  }
  .top {
    padding-block: 1rem;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem 1rem;
  }
  .mark {
    font-family: var(--serif);
    font-size: 1.35rem;
    font-weight: 700;
    letter-spacing: 0.01em;
    color: var(--ink);
    text-decoration: none;
  }
  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.25rem;
  }
  .foot {
    padding-block: 2rem;
    color: var(--muted);
    font-size: 0.92rem;
  }
  .foot p {
    margin: 0;
  }
</style>
