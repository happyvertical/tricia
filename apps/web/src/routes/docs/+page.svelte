<svelte:head>
  <title>Tricia documentation</title>
  <meta
    name="description"
    content="How the Tricia app shell works today: getting started, importing a spreadsheet, changes waiting and Apply, the assistant, approvals and undo, calculated fields and reports."
  />
</svelte:head>

<main id="main" class="wrap page">
  <h1>Documentation</h1>
  <p>
    This describes the app shell that Tricia is built on, as it works today on smrt 0.76.1. Tricia
    is in desktop beta. The screenshots in the
    <a href="https://github.com/happyvertical/tricia#readme">README</a> show the main screens.
  </p>

  <nav aria-label="On this page">
    <ul class="toc">
      <li><a href="#start">Getting started</a></li>
      <li><a href="#import">Importing a spreadsheet</a></li>
      <li><a href="#draft">Changes waiting and Apply</a></li>
      <li><a href="#assistant">Changing your app with the assistant</a></li>
      <li><a href="#approvals">Approvals and undo</a></li>
      <li><a href="#calculated">Calculated fields</a></li>
      <li><a href="#reports">Reports</a></li>
      <li><a href="#install">Install, update and uninstall</a></li>
      <li><a href="#data">Your data</a></li>
      <li><a href="#troubleshooting">Troubleshooting</a></li>
      <li><a href="#known-issues">Known issues</a></li>
      <li><a href="#privacy">Privacy, analytics and error reporting</a></li>
      <li><a href="#support">Getting help</a></li>
      <li><a href="#faq">FAQ</a></li>
    </ul>
  </nav>

  <h2 id="start">Getting started</h2>
  <p>
    There is no published installer yet. To run the app shell yourself, follow the steps on the
    <a href="/download/#run">download page</a>. Then:
  </p>
  <ol>
    <li>Open the one-time setup link and enter your name and email to create the owner. You are the only user.</li>
    <li>
      The welcome page asks you to connect an AI: Claude Code, a ChatGPT sign-in, Codex, or an API
      key under Advanced. You can skip it. Without one the assistant and workbook import stay off,
      and the rest of the app works.
    </li>
    <li>
      Import an existing <code>.xlsx</code> workbook, or ask the assistant to build what you need.
      Both use the AI connection from the previous step.
    </li>
  </ol>
  <p>
    Your data is stored in a local database in the app's own data folder (the folder you chose at setup when you run from source).
  </p>

  <h2 id="import">Importing a spreadsheet</h2>
  <p>
    Open <strong>Import</strong> (<code>/import</code>) and choose an <code>.xlsx</code> workbook.
    Importing needs a connected AI account and no unapplied changes already waiting.
  </p>
  <p>
    Tricia profiles the workbook and sends only its structure, formulas and a handful of sample
    rows to your AI provider — never the whole file — to propose tables, typed fields, links between
    tables, and calculated fields. She then loads the rows into a held copy and checks row counts,
    numeric totals and values against the workbook.
  </p>
  <ul>
    <li>
      <strong>Size limits:</strong> workbooks up to <strong>25 MiB</strong> and
      <strong>250,000 cells</strong> by default. You can adjust the cell limit between
      <strong>1,000</strong> and <strong>2,000,000</strong> under <code>/settings/import</code>.
      Very wide or complex workbooks whose structural summary exceeds 120,000 characters are
      refused rather than truncated. The importer's default also refuses any table over 10,000 rows.
    </li>
    <li>
      <strong>Formulas and proof:</strong> formulas that cannot be translated keep their saved
      values as plain columns and are listed under <em>Formulas not translated</em>. If a load fails
      its proof, the held copy is discarded and your live app is untouched.
    </li>
    <li>
      <strong>Applying:</strong> review the proposed tables, row counts, findings and proof, then
      press <strong>Apply</strong> on the waiting changes to make them live, or choose <strong>Discard</strong> to
      drop the import. Importing builds new tables; re-importing into existing tables is not built
      yet.
    </li>
  </ul>

  <h2 id="draft">Changes waiting and Apply</h2>
  <p>
    Changes you ask for, and imports, do not touch your app straight away. They collect on the
    <strong>Changes waiting</strong> page (<code>/changes</code>), and a pill at the top of the app
    shows how many there are. Each change is a card you can remove, rename or comment on.
  </p>
  <p>
    <strong>Apply</strong> makes the waiting changes part of your app in one step.
    <strong>Discard all</strong> drops them. Records from a verified workbook import are applied
    with its changes.
  </p>

  <h2 id="assistant">Changing your app with the assistant</h2>
  <p>
    The assistant sits beside your app. You ask in plain words, for example for a new list or a new
    field, and it makes the change. It runs on your own AI account, so it needs the connection from
    the welcome page. Its changes collect on the Changes waiting page until you press Apply.
  </p>

  <h2 id="approvals">Approvals and undo</h2>
  <p>
    Risky changes wait on the <strong>Approvals</strong> page until you press <strong>Approve</strong>
    or <strong>Deny</strong>. Each card says what would change. Removing a field, changing a
    field's type and deleting a record are risky.
  </p>
  <p>
    The <strong>History</strong> page lists every change to your app, newest first. You can undo
    the latest change from there. Each entry is one applied batch, such as
    <em>Applied 2 changes</em>, and the newest one has an <strong>Undo these changes</strong>
    button. Undo is switched off while changes are waiting. When a field is removed its
    stored values are archived, and undo restores them until old archives are cleaned up.
  </p>

  <h2 id="calculated">Calculated fields</h2>
  <p>
    A calculated field works out its value from other fields in the same list, for example
    <em>Total</em> as <em>Quantity × Unit price</em>. It is marked <em>calculated</em> on the form,
    shows its formula, and cannot be edited by hand. You can use it in reports.
  </p>

  <h2 id="reports">Reports</h2>
  <p>
    Reports appear under <strong>Reports</strong> in the menu. A report shows totals from a list,
    grouped by something such as a customer or a month. Switch between <strong>Chart</strong> and
    <strong>Table</strong>, choose <strong>Run again</strong> to refresh it, or
    <strong>Download CSV</strong>.
  </p>

  <h2 id="install">Install, update and uninstall</h2>
  <p>
    Signed installers are listed on
    <a href="https://github.com/happyvertical/tricia/releases">GitHub Releases</a> and on the
    <a href="/download/">download page</a>. If nothing is listed yet, the first release has not been
    cut, and you can run the app shell from source by following the
    <a href="/download/#run">download page</a>.
  </p>
  <ul>
    <li>
      <strong>System requirements:</strong> to run from source you need Node 26, pnpm 11 and git.
      Installers are for macOS (Apple silicon) and Linux (x64).
    </li>
    <li>
      <strong>Update:</strong> from source, check out a newer smrt release, rebuild, and start it
      with the same data folder. Installed apps read a signed update feed (<code>latest.json</code>) on GitHub Releases, verify it against the updater public key built into the app, and tell you when a newer version exists. Download the newer installer to update; updating inside the app is not available yet.
    </li>
    <li>
      <strong>Uninstall:</strong> stop the app and delete it (the smrt checkout you built, or the
      installed app once there is one). Your data is not inside the app. To remove it too, delete
      the app's data folder (see <a href="#data">Your data</a>).
    </li>
  </ul>

  <h2 id="data">Your data</h2>
  <ul>
    <li>
      <strong>Where it lives:</strong> in a local database inside the app's own data folder (the
      <code>SMRT_DATA_DIR</code> folder you chose when running from source). Keep it
      private to you.
    </li>
    <li>
      <strong>Export:</strong> each report has a <strong>Download CSV</strong> button. Exporting
      the whole app to a spreadsheet file is not built.
    </li>
    <li>
      <strong>Delete your data:</strong> stop the app, then delete the data folder. This cannot be
      undone unless you made a copy.
    </li>
    <li>
      <strong>Back up:</strong> stop the app, then copy the whole data folder somewhere safe. The
      folder holds files and directories only, so a plain copy is a complete copy. Your AI sign-in
      is stored in the same folder, so protect the copy the same way.
    </li>
    <li>
      <strong>Restore:</strong> stop the app, put the copied folder back in place (or point the
      app at it), and start the app. A built-in backup and restore screen has not been verified
      for this release, so rely on a folder copy for now.
    </li>
  </ul>

  <h2 id="troubleshooting">Troubleshooting</h2>
  <dl>
    <dt>The assistant is off, or Import is unavailable</dt>
    <dd>
      No AI account is connected. Connect one from the welcome page (Claude Code, a ChatGPT
      sign-in, Codex, or an API key under Advanced). The rest of the app works without one.
    </dd>
    <dt>An import is refused</dt>
    <dd>
      Workbooks are limited to 25 MiB and 250,000 cells by default. Raise the cell limit (1,000 to
      2,000,000) under <code>/settings/import</code>, or split the workbook. A workbook whose
      structural summary exceeds 120,000 characters is refused rather than truncated.
    </dd>
    <dt>Import will not start because of unapplied changes</dt>
    <dd>
      Importing needs no unapplied changes already waiting. Apply and approve them, or choose
      <strong>Discard</strong>, then import again.
    </dd>
    <dt>The port is already in use</dt>
    <dd>
      When running from source, pick a different <code>PORT</code> and use the same value, in the
      <code>ORIGIN</code> too, for setup, start and the setup link. See the
      <a href="/download/#run">download page</a>.
    </dd>
  </dl>

  <h2 id="known-issues">Known issues</h2>
  <ul>
    <li>Re-importing a workbook into existing tables is not built. Importing builds new tables.</li>
    <li>Exporting your whole app as an <code>.xlsx</code> file is not built. Reports download as CSV.</li>
    <li>There are no Windows builds yet.</li>
    <li>
      The screenshots in the README were taken before workbook import was added, so they do not show it.
    </li>
  </ul>

  <h2 id="support">Getting help</h2>
  <p>
    Support is best-effort and has no promised response time. See the
    <a href="/support/">support page</a>, ask in
    <a href="https://github.com/happyvertical/tricia/discussions">GitHub Discussions</a>, or report
    a bug in <a href="https://github.com/happyvertical/tricia/issues/new/choose">GitHub Issues</a>.
    In the desktop app you can also use <strong>Report a problem</strong>, which is opt-in.
  </p>

  <h2 id="privacy">Privacy, analytics and error reporting</h2>
  <ul>
    <li>
      <strong>Desktop error reports (strictly opt-in):</strong> The desktop app reports nothing by
      default. Crash and error reporting stays off until you explicitly turn it on in Support
      &amp; Privacy settings, and turning it off stops reporting immediately. When enabled, reports
      carry only the redacted exception (error type and base file names, with error messages and
      paths stripped) — never your spreadsheets, database contents, request data, user identity, or
      breadcrumbs.
    </li>
    <li>
      <strong>Problem reports:</strong> Submitting a problem from the desktop app sends only what
      you enter, any screenshot you choose to attach, and the app version, platform, and update
      status shown before you send.
    </li>
    <li>
      <strong>Website analytics and server errors:</strong> When configured, this website records
      cookieless page views using only route templates (never query strings, fragments, or visitor
      cookies). Website error reports carry only the redacted exception with route template, HTTP
      method, and status tags — no request data, user identity, or breadcrumbs.
    </li>
  </ul>

  <h2 id="faq">FAQ</h2>
  <h3>Can I download Tricia?</h3>
  <p>
    Yes, once a release is published: signed installers for macOS (Apple silicon) and Linux (x64)
    are on <a href="/download/">GitHub Releases and the download page</a>. If none is listed yet,
    the first release has not been cut and you can run from source.
  </p>
  <h3>Where is my data?</h3>
  <p>In a local database on your own computer, in the app's own data folder.</p>
  <h3>Whose AI account does the assistant use?</h3>
  <p>
    Yours. Tricia does not supply one. What the assistant needs to answer you, including your data,
    goes to the AI provider you chose.
  </p>
  <h3>Do I need an AI account to use the app?</h3>
  <p>
    Not to use an existing app. Without one the assistant and workbook import are off, and you can
    still use your lists, forms and reports.
  </p>
  <h3>Which systems does it run on?</h3>
  <p>macOS (Apple silicon) and Linux (x64) so far.</p>
  <h3>Are there cloud services?</h3>
  <p>Optional cloud services are planned. None are built.</p>
</main>
