<script lang="ts">
  const raw = 'https://raw.githubusercontent.com/happyvertical/tricia/main/docs/screenshots';
  const shots = [
    ['01-home.png', 'Home page with the menu and assistant panel'],
    ['02-orders-list.png', 'A list of orders with a calculated total'],
    ['03-order-form.png', 'An order form with a calculated field'],
    ['04-report.png', 'A sales report as a bar chart'],
    ['05-draft-review.png', 'Reviewing a draft'],
    ['06-approval.png', 'An approval card'],
    ['07-history.png', 'History with undo'],
  ];
  const light = [
    ['Background', '--bg', '#f1f5f2'],
    ['Paper', '--paper', '#fbfdfb'],
    ['Ink', '--ink', '#12201b'],
    ['Muted text', '--muted', '#475750'],
    ['Accent', '--accent', '#0a6354'],
    ['Highlight', '--mark', '#ffe28a'],
    ['Highlight ink', '--mark-ink', '#2b2100'],
  ];
  const dark = [
    ['Background', '--bg', '#0d1511'],
    ['Paper', '--paper', '#131e19'],
    ['Ink', '--ink', '#e5efe9'],
    ['Muted text', '--muted', '#a6b9b0'],
    ['Accent', '--accent', '#6fd9be'],
    ['Highlight', '--mark', '#4a3b05'],
    ['Highlight ink', '--mark-ink', '#ffe9a6'],
  ];
</script>

<svelte:head>
  <title>Tricia brand and press kit</title>
  <meta
    name="description"
    content="Name usage, descriptions, colours, fonts, logo rules and screenshots for writing about Tricia."
  />
</svelte:head>

<main id="main" class="wrap page">
  <h1>Brand and press kit</h1>
  <p class="note">
    Tricia is in development and has no release yet. Please do not describe it as available.
  </p>

  <h2 id="name">Name</h2>
  <p>
    Write &ldquo;Tricia&rdquo;. Use &ldquo;Tricia by HappyVertical&rdquo; when the maker matters.
    Do not add spaces, capitals or suffixes.
  </p>

  <h2 id="descriptions">Descriptions</h2>
  <h3>One line</h3>
  <p>
    Tricia is a free, open source desktop app that turns the spreadsheets a business runs on into
    an app.
  </p>
  <h3>50 words</h3>
  <p>
    Tricia is a free, open source desktop app for one person. It turns the spreadsheets a business
    runs on into an app with lists, forms and reports. A built-in assistant changes the app when
    you ask, using your own AI account. Your data stays in a local folder. Tricia is in
    development.
  </p>
  <h3>150 words</h3>
  <p>
    Tricia is a free, open source desktop app for one person, built by HappyVertical. It takes the
    spreadsheets a business already runs on and turns them into an app with lists, forms,
    calculated fields and reports. Import an existing workbook, or ask the built-in assistant to
    build what you need.
  </p>
  <p>
    The assistant runs on your own AI account, so Tricia supplies no AI service. Risky changes wait
    for your approval, drafts let you test before publishing, and a history page lets you undo.
    Your data is stored in a local database in the app's own data folder; workbook import sends only
    structure, formulas and a few sample rows to your AI provider, never the whole file. Desktop
    error reporting is off unless you opt in.
  </p>
  <p>
    Tricia is under the MIT license and runs on the smrt framework. It is in development, has no
    signed release yet, and is planned for macOS and Linux first.
  </p>

  <h2 id="colour">Colour</h2>
  <p>
    Values are the tokens in <code>apps/web/src/app.css</code>. Ratios are WCAG 2 contrast.
  </p>
  <h3>Light</h3>
  <ul>
    {#each light as [name, token, hex]}
      <li><strong>{name}</strong> <code>{token}</code> <code>{hex}</code></li>
    {/each}
  </ul>
  <p>
    Ink on background 15.29:1. Ink on paper 16.46:1. Muted on background 6.95:1. Muted on paper
    7.48:1. Accent on background 6.52:1. Accent on paper 7.02:1. Highlight ink on highlight 12.50:1.
  </p>
  <h3>Dark</h3>
  <ul>
    {#each dark as [name, token, hex]}
      <li><strong>{name}</strong> <code>{token}</code> <code>{hex}</code></li>
    {/each}
  </ul>
  <p>
    Ink on background 15.77:1. Ink on paper 14.55:1. Muted on background 9.00:1. Muted on paper
    8.30:1. Accent on background 10.90:1. Accent on paper 10.06:1. Highlight ink on highlight
    9.10:1.
  </p>
  <p>
    The icon uses <code>#0b6a5a</code> with <code>#f3f6f4</code>, 5.99:1.
  </p>

  <h2 id="type">Fonts</h2>
  <ul>
    <li>Headings: Charter, Iowan Old Style, Palatino Linotype, Book Antiqua, Georgia, serif.</li>
    <li>Body: the system UI font (system-ui, Segoe UI, Roboto, sans-serif).</li>
    <li>Code: ui-monospace, SF Mono, Menlo, Consolas, monospace.</li>
  </ul>
  <p>No fonts are bundled; each reader's system supplies them.</p>

  <h2 id="logo">Logo</h2>
  <ul>
    <li>Clear space: keep at least a quarter of the icon's width free on every side.</li>
    <li>Minimum size: 16 px for the icon; 24 px recommended.</li>
    <li>Light: green tile with the pale mark. Dark: the same tile; do not recolour it.</li>
    <li>Mono: a single flat colour, either the tile in ink on light or in pale on dark.</li>
  </ul>
  <p>Never:</p>
  <ul>
    <li>stretch, rotate, outline or add shadows or effects;</li>
    <li>change the colours outside the mono version;</li>
    <li>place it on a busy image or low-contrast background;</li>
    <li>imply endorsement by Tricia or HappyVertical.</li>
  </ul>

  <h2 id="downloads">Downloads</h2>
  <p>
    The icon is available now as <a href="/favicon.svg">favicon.svg</a>. Other assets will arrive
    with the logo set.
  </p>

  <h2 id="screenshots">Screenshots</h2>
  <p>
    These come from smrt 0.62.0, before workbook import existed, so they may differ from the
    current app.
  </p>
  <ul>
    {#each shots as [file, label]}
      <li><a href="{raw}/{file}">{label}</a></li>
    {/each}
  </ul>
</main>
