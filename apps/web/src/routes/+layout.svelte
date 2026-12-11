<script lang="ts">
  import '../app.css';
  import { enableAnalytics } from '@happyvertical/smrt-product-kit/analytics';
  import { untrack } from 'svelte';
  import { dev } from '$app/env';
  import * as publicEnv from '$app/env/public';
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/state';
  import { canonicalUrl, OG_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE } from '../lib/site';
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

<svelte:head>
  <link rel="canonical" href={canonicalUrl(page.url.pathname)} />
  <meta property="og:site_name" content={SITE_NAME} />
  <meta property="og:type" content="website" />
  <meta property="og:title" content={SITE_TITLE} />
  <meta property="og:description" content={SITE_DESCRIPTION} />
  <meta property="og:url" content={canonicalUrl(page.url.pathname)} />
  <meta property="og:image" content={OG_IMAGE.url} />
  <meta property="og:image:width" content={String(OG_IMAGE.width)} />
  <meta property="og:image:height" content={String(OG_IMAGE.height)} />
  <meta property="og:image:alt" content={OG_IMAGE.alt} />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content={OG_IMAGE.url} />
  <meta name="twitter:image:alt" content={OG_IMAGE.alt} />
</svelte:head>

<a class="skip" href="#main">Skip to content</a>

<header class="top">
  <div class="wrap bar">
    <a class="mark" href="/"><span class="face" aria-hidden="true"></span>Tricia</a>
    <nav aria-label="Site">
      <a href="/download/">Download</a>
      <a href="/docs/">Documentation</a>
      <a href="/about/">About</a>
      <a href="/support/">Support</a>
      <a href={repo}>Source on GitHub</a>
    </nav>
  </div>
</header>

{@render children()}

<footer class="foot">
  <div class="wrap">
    <p>
      Tricia by HappyVertical. No sign-up required; site analytics use no cookies and desktop error
      reports are off until you opt in. <a href="/privacy/">Privacy details</a>.
    </p>
    <nav class="legal" aria-label="Footer">
      <a href="/privacy/">Privacy</a>
      <a href="/terms/">Terms</a>
      <a href={`${repo}/blob/main/LICENSE`}>Licence (MIT)</a>
      <a href="/about/">About</a>
      <a href="/support/">Help and support</a>
      <a href="/changelog/">Changelog</a>
      <a href={repo}>GitHub</a>
    </nav>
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
    align-items: center;
    gap: 0.5rem 1rem;
  }
  /* logo-AB: her face beside the serif name. The face is a mask, so it takes the text colour in
     both themes. */
  .mark {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font-family: var(--serif);
    font-size: 1.35rem;
    font-weight: 700;
    letter-spacing: 0.01em;
    color: var(--ink);
    text-decoration: none;
  }
  .face {
    width: 1.75em;
    height: 1.75em;
    margin-block: -0.4em;
    background: currentColor;
    mask: url('/brand/tricia-face.svg') center / contain no-repeat;
  }
  @media (forced-colors: active) {
    .face {
      background: CanvasText;
    }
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
  .legal {
    margin-top: 1rem;
    gap: 0.5rem 1.25rem;
  }
  .legal a {
    display: inline-block;
    padding-block: 0.25rem;
  }
</style>
