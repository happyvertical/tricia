<script lang="ts">
  import { onMount } from 'svelte';
  import {
    buildDate,
    fetchReleases,
    formatDate,
    RELEASES_URL,
    type Release,
    versionOf,
  } from '../lib/releases';
  import Sketch from '../lib/Sketch.svelte';
  import { SECONDARY_LINE, SITE_DESCRIPTION, SITE_TITLE, TAGLINE } from '../lib/site';

  const shots = [
    {
      file: '01-home',
      alt: 'The home page of an app, with its menu and the assistant panel beside it',
      caption: 'An app, with the assistant beside it.',
    },
    {
      file: '04-report',
      alt: 'A report showing sales by customer as a bar chart',
      caption: 'A report, as a chart or a table, with a CSV download.',
    },
    {
      file: '05-changes-waiting',
      alt: 'The Changes waiting page, listing two fields to add, with an Apply button',
      caption: 'Changes wait until you press Apply.',
    },
  ];

  let latest = $state<Release | null>(null);

  // Fills in the latest version once GitHub answers. The static text below is true either way.
  onMount(async () => {
    try {
      latest = (await fetchReleases()).rolling;
    } catch {
      latest = null;
    }
  });

  const repo = 'https://github.com/happyvertical/tricia';
  const smrt = 'https://github.com/happyvertical/smrt';
  const arthur = 'https://arthur.happyvertical.com';
</script>

<svelte:head>
  <title>{SITE_TITLE}</title>
  <meta name="description" content={SITE_DESCRIPTION} />
</svelte:head>

<main id="main">
  <section class="hero">
    <div class="wrap">
      <h1>{TAGLINE}</h1>
      <p class="claim">{SECONDARY_LINE}</p>
      <p class="lede">
        You bring a workbook or say what you want in plain words, she prepares the change, you
        press Apply, and you approve anything risky.
      </p>
      <p class="stage">
        <span class="badge">Desktop beta</span>
        {#if latest}
          Latest signed build{#if versionOf(latest.assets)}: {versionOf(latest.assets)}{/if}{#if formatDate(buildDate(latest))},
            {formatDate(buildDate(latest))}{/if}. Installers are on
          <a href={latest.url}>GitHub Releases</a>.
        {:else}
          Installers for macOS (Apple silicon), Windows (x64) and Linux (x64) are on GitHub
          Releases.
        {/if}
      </p>
      <p class="cta">
        <a class="button primary" href={RELEASES_URL}>Download from GitHub Releases</a>
      </p>
      <p class="help">
        <a href="/docs/">Documentation</a> · <a href="/support/">Get help</a> ·
        <a href="/download/#run">Run from source</a>
      </p>
    </div>
  </section>

  <section class="wrap prose" aria-labelledby="see-h">
    <h2 id="see-h">What it looks like</h2>
    <p>
      The app shell Tricia is built on, in a made-up bakery with invented data. The assistant is off
      here because no AI account is connected. The pictures follow your light or dark setting.
    </p>
    <div class="shots">
      {#each shots as shot (shot.file)}
        <figure>
          <picture>
            <source
              srcset={`/screenshots/${shot.file}-dark.png`}
              media="(prefers-color-scheme: dark)"
            />
            <img
              src={`/screenshots/${shot.file}.png`}
              alt={shot.alt}
              width="1280"
              height="800"
              loading="lazy"
            />
          </picture>
          <figcaption>{shot.caption}</figcaption>
        </figure>
      {/each}
    </div>
  </section>

  <section class="band" aria-labelledby="sketch-h">
    <div class="wrap">
      <h2 id="sketch-h">The idea in four pictures</h2>
      <Sketch />
    </div>
  </section>

  <section class="wrap prose" aria-labelledby="what-h">
    <h2 id="what-h">What Tricia is</h2>
    <p>
      A desktop app for one person: the owner. It holds the lists, fields and screens a small
      business needs, and the owner shapes them by talking to a built-in assistant instead of
      learning database tools.
    </p>
    <p>
      She is for someone whose business lives in spreadsheets and who wants real forms and reports
      without hiring a developer.
    </p>
  </section>

  <section class="wrap prose" aria-labelledby="how-h">
    <h2 id="how-h">How it works</h2>
    <ol class="steps">
      <li>
        <h3>Start from your spreadsheets</h3>
        <p>
          Give Tricia an <code>.xlsx</code> workbook. She proposes the tables, fields and formulas,
          loads the rows into a held copy, and proves the totals against your workbook.
        </p>
      </li>
      <li>
        <h3>Talk to the assistant</h3>
        <p>
          Ask for a new list, a new field or a changed screen. The assistant makes the change.
          Building and changing an app this way is already how the underlying app shell works.
        </p>
      </li>
      <li>
        <h3>Approve risky changes</h3>
        <p>
          Changes that could lose or overwrite data wait until you press Approve. The assistant
          does not get to decide that.
        </p>
      </li>
      <li>
        <h3>Undo</h3>
        <p>Changes are versioned and can usually be undone.</p>
      </li>
    </ol>
    <p>
      So Tricia builds herself, but you steer. Risky changes wait for your approval.
    </p>
  </section>

  <section class="wrap prose" aria-labelledby="yours-h">
    <h2 id="yours-h">Your data, your AI</h2>
    <ul>
      <li>Your data is stored in a local database on your own machine.</li>
      <li>
        The assistant can run on your own computer. On a Mac with Apple silicon, Tricia downloads
        the model for you once, about 3.4 GB. On any computer she can use a model you run with
        <a href="https://ollama.com/download">Ollama</a>. After that you need no AI account and no
        internet to use it.
      </li>
      <li>
        Prefer an online AI? Connect your own account. Then your question, the conversation so far
        and the app data needed to answer it go to that provider.
      </li>
    </ul>
  </section>

  <section class="band" aria-labelledby="status-h">
    <div class="wrap">
      <h2 id="status-h">Where things stand</h2>
      <div class="cols">
        <div>
          <h3>Works in the app shell today</h3>
          <ul>
            <li>Importing an <code>.xlsx</code> workbook, proven against the sheet</li>
            <li>Building and changing lists and fields by conversation</li>
            <li>Approval for risky changes</li>
            <li>Versioned changes, and undo</li>
            <li>Calculated fields</li>
            <li>Reports, as a chart or a table, with a CSV download</li>
            <li>An assistant that runs on your own computer, with no AI account</li>
          </ul>
        </div>
        <div>
          <h3>Next for Tricia</h3>
          <ul>
            <li>Downloading a model inside the app on Windows, Linux and Intel Macs</li>
            <li>Tricia on Android, working on its own on the phone (test builds only)</li>
            <li>Updating inside the app</li>
            <li>Re-importing into existing tables and exporting back to <code>.xlsx</code></li>
          </ul>
        </div>
        <div>
          <h3>Not there yet</h3>
          <ul>
            <li>Optional cloud services are planned</li>
          </ul>
        </div>
      </div>
    </div>
  </section>

  <section class="wrap prose" aria-labelledby="open-h">
    <h2 id="open-h">Open source, built on smrt</h2>
    <p>
      Tricia is open source. She is the
      <a href={smrt}>smrt</a> app shell with its built-in assistant, packaged as a desktop app. The
      shared code lives in smrt, so what improves there improves Tricia.
    </p>
    <p>
      <a href={repo}>Tricia on GitHub</a> is where releases and the update feed are published.
    </p>
    <p>
      Tricia has a sibling: <a href={arthur}>Arthur</a> builds himself from the full smrt toolkit.
    </p>
  </section>
</main>

<style>
  .hero {
    padding-block: clamp(2rem, 7vw, 5rem) clamp(2.5rem, 6vw, 4rem);
    background-image:
      linear-gradient(var(--grid) 1px, transparent 1px),
      linear-gradient(90deg, var(--grid) 1px, transparent 1px);
    background-size: 2rem 2rem;
    border-block: 1px solid var(--rule);
  }
  h1 {
    font-family: var(--serif);
    font-size: clamp(2.1rem, 6.5vw, 4rem);
    line-height: 1.08;
    letter-spacing: -0.015em;
    margin: 0 0 1.25rem;
    max-width: 18ch;
    text-wrap: balance;
  }
  .claim {
    font-size: clamp(1.1rem, 2.6vw, 1.3rem);
    font-weight: 600;
    margin: -0.5rem 0 1rem;
  }
  .lede {
    font-size: clamp(1.1rem, 2.6vw, 1.35rem);
    max-width: 38rem;
    margin: 0 0 1.25rem;
  }
  .stage {
    margin: 0;
    max-width: 38rem;
  }
  .badge {
    display: inline-block;
    margin-right: 0.5rem;
    padding: 0.1rem 0.65rem;
    background: var(--mark);
    color: var(--mark-ink);
    border: 1px solid var(--mark-edge);
    border-radius: 999px;
    font-size: 0.9rem;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
  .help {
    margin: 1rem 0 0;
  }

  .shots {
    display: grid;
    gap: 1.5rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  }
  .shots figure {
    margin: 0;
  }
  .shots img {
    display: block;
    width: 100%;
    height: auto;
    border: 1px solid var(--rule);
    border-radius: 0.5rem;
  }
  .shots figcaption {
    margin-top: 0.4rem;
    color: var(--muted);
    font-size: 0.95rem;
  }
  .cta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin: 1.25rem 0 0;
  }
  h2 {
    font-family: var(--serif);
    font-size: clamp(1.5rem, 4vw, 2rem);
    line-height: 1.2;
    margin: 0 0 1rem;
  }
  h3 {
    font-size: 1.05rem;
    margin: 0 0 0.35rem;
  }
  .band {
    padding-block: clamp(2rem, 5vw, 3.5rem);
    background: var(--paper);
    border-bottom: 1px solid var(--rule);
  }
  .prose {
    padding-block: clamp(1.75rem, 4vw, 2.75rem);
  }
  .prose > p,
  .prose > ul {
    max-width: 40rem;
  }
  .prose p {
    margin: 0 0 1rem;
  }
  .steps {
    list-style: none;
    margin: 0 0 1.25rem;
    padding: 0;
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
    counter-reset: step;
  }
  .steps li {
    counter-increment: step;
    border-top: 3px solid var(--ink);
    padding-top: 0.6rem;
  }
  .steps li::before {
    content: counter(step);
    font-family: var(--mono);
    color: var(--accent);
    font-weight: 700;
  }
  .steps p {
    margin: 0;
    font-size: 0.98rem;
  }
  .cols {
    display: grid;
    gap: 1.5rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  }
  .cols ul {
    margin: 0;
    padding-left: 1.2rem;
  }
</style>
