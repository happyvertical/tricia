<svelte:head>
  <title>Tricia privacy policy</title>
  <meta
    name="description"
    content="Privacy policy for Tricia: where your data lives, what leaves your computer, and what the website and optional error reports collect."
  />
</svelte:head>

<main id="main" class="wrap page">
  <h1>Privacy policy</h1>

  <p>Effective date: 2026-12-07.</p>

  <h2 id="who">Who is responsible</h2>
  <p>
    Tricia is made by Happy Vertical Corporation (&ldquo;HappyVertical&rdquo;), which runs this
    website. To reach us, use the
    <a href="/support/">support page</a>: GitHub Discussions or Issues for general questions, or a
    <a href="https://github.com/happyvertical/tricia/security/advisories/new"
      >private security advisory</a
    >
    for anything sensitive. We do not publish an email address yet.
  </p>

  <h2 id="local">Your data stays on your computer</h2>
  <p>
    The desktop app stores your data in a local database in the app's own data folder (when you run
    the app shell from source, in the folder you chose at setup). HappyVertical does not receive it.
  </p>

  <h2 id="ai">Your AI</h2>
  <p>
    You choose where the assistant runs. With a model on your own computer, your questions and your
    data stay on it. Downloading that model once contacts the site that hosts it, and sends none of
    your data.
  </p>
  <p>
    If you connect an online AI instead, what the assistant needs to answer you, including your
    data, goes to the provider you chose, under that provider's terms and privacy policy. Tricia
    does not switch from a model on your computer to an online one by herself.
  </p>

  <h2 id="reports">Problem reports</h2>
  <p>
    If you choose <strong>Report a problem</strong> in the desktop app and submit the form, it sends
    what you enter, a screenshot only if you attach one, and the app version, platform and update
    status shown before you send. These go through the relay at tricia.happyvertical.com to
    HappyVertical's support system (Work). When that service is not available, the app instead
    opens GitHub Discussions or Issues and sends nothing itself; what you post there is public and
    handled under GitHub's terms and privacy policy. Nothing is sent unless you submit a report.
  </p>

  <h2 id="errors">Desktop error reports (opt-in)</h2>
  <p>
    Error reporting is strictly opt-in and off by default. You can turn it on in Support &amp;
    Privacy settings, and turning it off stops reporting immediately. A report carries only a
    redacted exception: the error type and, for each stack frame, the base file name, function name,
    line and column number and an in-app flag. It excludes error messages, file paths, your
    spreadsheets, database contents and user identity.
  </p>

  <h2 id="updates">Update checks</h2>
  <p>
    The desktop app checks GitHub Releases to see whether a newer version exists. GitHub receives
    that request under its own privacy terms.
  </p>

  <h2 id="web">This website</h2>
  <p>
    When configured, the website records cookieless page views that use route templates only
    (never query strings, fragments or visitor cookies), and sends redacted server error reports
    (exception, route template, HTTP method and status). It sets no advertising or tracking
    cookies.
  </p>

  <h2 id="sale">No ads, no selling data</h2>
  <p>Tricia shows no ads, and HappyVertical does not sell your data.</p>

  <h2 id="retention">Retention</h2>
  <p>
    HappyVertical keeps no copy of your Tricia data. Problem reports sent to the support service
    are kept only as long as needed to answer and fix the problem, and deleted when you ask. The
    site's cookieless page counts and any opt-in error reports are kept only as long as needed to
    run and fix the software. GitHub keeps what you post there under its own terms.
  </p>

  <h2 id="export">Export and deletion</h2>
  <ul>
    <li>
      <strong>Export:</strong> reports can be downloaded as CSV, and your data folder holds your
      data in a local database you can copy.
    </li>
    <li>
      <strong>Delete local data:</strong> delete the data folder. HappyVertical holds no copy of it.
    </li>
    <li>
      <strong>Delete support data:</strong> ask for it to be removed in a support case, or edit or
      delete your own GitHub posts.
    </li>
  </ul>

  <h2 id="changes">Changes to this policy</h2>
  <p>
    We will update this page and its effective date when the policy changes. Earlier versions
    remain in the
    <a href="https://github.com/happyvertical/tricia">repository history</a>.
  </p>
</main>
