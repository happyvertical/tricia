export const SUPPORT_PAGE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Tricia — Support &amp; Privacy</title>
    <link rel="stylesheet" href="/_desktop/support.css" />
    <script src="/_desktop/support.js" defer></script>
  </head>
  <body>
    <header class="topbar">
      <div class="topbar-inner">
        <a class="back-link" href="/">← Back to Tricia</a>
        <span class="title">Support &amp; Privacy</span>
      </div>
    </header>

    <main class="container">
      <section class="card" aria-labelledby="privacy-h">
        <h1 id="privacy-h">Crash &amp; error reporting</h1>
        <p class="muted">
          Off by default. When enabled, Tricia sends only the redacted exception (error type and
          base file names) through <code id="relay-url">https://tricia.happyvertical.com</code>.
          Your spreadsheets, database, error messages, file paths, and identity are never sent.
        </p>
        <label class="toggle-row" for="opt-in-toggle">
          <input id="opt-in-toggle" type="checkbox" />
          <span>Send redacted crash and error reports</span>
        </label>
        <p id="opt-in-status" class="status-line" aria-live="polite"></p>
      </section>

      <section class="card" aria-labelledby="report-h">
        <h2 id="report-h">Report a problem</h2>
        <p id="support-banner" class="notice" hidden></p>
        <div id="help-fallback" class="notice" hidden>
          <p>
            <strong>Need help?</strong> The in-app support relay is not available, so reach us on
            GitHub instead (if a link does not open, copy the address into your browser):
          </p>
          <ul>
            <li>
              <a id="help-discussions" href="https://github.com/happyvertical/tricia/discussions" target="_blank" rel="noopener noreferrer">Ask a question on GitHub Discussions (Q&amp;A)</a><br><code>https://github.com/happyvertical/tricia/discussions</code>
            </li>
            <li>
              <a id="help-issues" href="https://github.com/happyvertical/tricia/issues/new/choose" target="_blank" rel="noopener noreferrer">Report a bug on GitHub Issues</a><br><code>https://github.com/happyvertical/tricia/issues/new/choose</code>
            </li>
          </ul>
          <p class="muted">
            Paste this into your issue. It contains only the app version and platform, no personal
            data or file paths.
          </p>
          <textarea id="help-diagnostics" rows="3" readonly></textarea>
          <div class="actions">
            <button id="help-copy-btn" type="button" class="secondary">Copy details</button>
            <span id="help-copy-status" class="status-line" aria-live="polite"></span>
          </div>
        </div>
        <form id="report-form">
          <div class="field">
            <label for="category">Category</label>
            <select id="category" name="category">
              <option value="bug">Bug</option>
              <option value="feature_request">Suggestion</option>
              <option value="question">Question</option>
              <option value="account">Account</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div class="field">
            <label for="subject">Subject (optional)</label>
            <input id="subject" name="subject" type="text" maxlength="160" placeholder="Short summary" />
          </div>
          <div class="field">
            <label for="description">What happened?</label>
            <textarea
              id="description"
              name="description"
              rows="5"
              required
              placeholder="Describe what you were doing and what went wrong."
            ></textarea>
          </div>
          <div class="field">
            <label for="screenshot">Screenshot (optional PNG, JPEG, or WebP, max 8 MiB)</label>
            <input id="screenshot" name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" />
          </div>
          <details class="diag-box">
            <summary>Diagnostics sent with your report</summary>
            <pre id="diag-preview">Loading…</pre>
          </details>
          <div class="actions">
            <button id="submit-btn" type="submit">Send report</button>
          </div>
          <p id="report-status" class="status-line" aria-live="polite"></p>
        </form>
      </section>

      <section class="card" aria-labelledby="requests-h">
        <div class="section-head">
          <h2 id="requests-h">My requests</h2>
          <button id="refresh-requests-btn" type="button" class="secondary">Refresh</button>
        </div>
        <div id="requests-list" class="requests-list">Loading…</div>
        <div id="request-detail" class="request-detail" hidden>
          <h3 id="detail-title"></h3>
          <div id="detail-timeline" class="timeline"></div>
          <form id="reply-form" class="reply-form">
            <textarea id="reply-body" rows="3" required placeholder="Write a follow-up…"></textarea>
            <button type="submit">Send reply</button>
          </form>
          <p id="reply-status" class="status-line" aria-live="polite"></p>
        </div>
      </section>

      <section class="card" aria-labelledby="updates-h">
        <div class="section-head">
          <h2 id="updates-h">Updates &amp; version</h2>
          <button id="check-updates-btn" type="button" class="secondary">Check for updates</button>
        </div>
        <p id="update-status" class="status-line">Checking…</p>
      </section>
    </main>
  </body>
</html>
`;

// Tricia's monochrome palette (Design Pack, tricia#36), as on tricia.happyvertical.com.
export const SUPPORT_PAGE_CSS = `:root {
  color-scheme: light dark;
  --bg: #fafafa;
  --card: #fdfdfd;
  --ink: #111111;
  --muted: #575757;
  --border: #bdbdbd;
  --control: #757575;
  --accent: #1a1a1a;
  --accent-ink: #fafafa;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #111111;
    --card: #1f1f1f;
    --ink: #ededed;
    --muted: #ababab;
    --border: #4a4a4a;
    --control: #8a8a8a;
    --accent: #e6e6e6;
    --accent-ink: #111111;
  }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font: 15px/1.5 system-ui, -apple-system, sans-serif;
}
.topbar {
  border-bottom: 1px solid var(--border);
  background: var(--card);
}
.topbar-inner {
  max-width: 780px;
  margin: 0 auto;
  padding: 0.75rem 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
/* Monochrome has no accent colour: links are told from text by weight and underline. */
a {
  color: var(--accent);
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 0.22em;
  font-weight: 600;
}
a:hover {
  text-decoration-thickness: 2px;
}
.title {
  font-weight: 600;
}
.container {
  max-width: 780px;
  margin: 0 auto;
  padding: 1.5rem 1.25rem 3rem;
  display: grid;
  gap: 1.25rem;
}
.card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 1.25rem;
}
h1, h2, h3 {
  margin: 0 0 0.5rem;
  font-size: 1.15rem;
}
.muted {
  color: var(--muted);
  margin: 0 0 0.9rem;
}
.toggle-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-weight: 600;
  cursor: pointer;
}
.field {
  display: grid;
  gap: 0.35rem;
  margin-bottom: 0.85rem;
}
label { font-weight: 500; }
input[type="text"], select, textarea {
  width: 100%;
  padding: 0.55rem 0.7rem;
  border: 1px solid var(--control);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
}
button {
  background: var(--accent);
  color: var(--accent-ink);
  border: 0;
  border-radius: 6px;
  padding: 0.55rem 1rem;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
button.secondary {
  background: transparent;
  color: var(--ink);
  border: 1.5px solid var(--accent);
}
button:disabled { opacity: 0.6; cursor: not-allowed; }
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.75rem;
}
.diag-box {
  margin: 0.5rem 0 1rem;
  font-size: 0.9rem;
}
.diag-box pre {
  margin: 0.5rem 0 0;
  padding: 0.6rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  overflow-x: auto;
  font-size: 0.82rem;
}
.status-line {
  margin: 0.65rem 0 0;
  font-size: 0.9rem;
  color: var(--muted);
}
.notice {
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  margin: 0 0 0.9rem;
}
.requests-list {
  display: grid;
  gap: 0.5rem;
}
.req-item {
  width: 100%;
  text-align: left;
  background: transparent;
  color: inherit;
  border: 1px solid var(--control);
  padding: 0.6rem 0.75rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.timeline {
  display: grid;
  gap: 0.5rem;
  margin: 0.75rem 0;
}
.msg {
  padding: 0.55rem 0.7rem;
  border: 1px solid var(--border);
  border-radius: 6px;
}
.reply-form {
  display: grid;
  gap: 0.5rem;
}
`;

/**
 * Plain-language summary of an update-awareness snapshot. Serialised into the
 * support page script, so it must stay self-contained (no closures).
 */
export function describeUpdate(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return 'Update status unavailable.';
  }
  const current = snapshot.currentVersion ? 'Version ' + snapshot.currentVersion : 'This version';
  switch (snapshot.status) {
    case 'up_to_date':
      return current + ' — you are up to date.';
    case 'update_available':
      return (
        current +
        ' — update available' +
        (snapshot.latestVersion ? ': version ' + snapshot.latestVersion : '') +
        '. Download it from the Tricia website.'
      );
    case 'unknown':
      return (
        current + ' — could not reach the update service. Check your connection and try again.'
      );
    case 'not_checked':
    default:
      return current + ' — not checked yet.';
  }
}

export const SUPPORT_PAGE_JS = `(() => {
  const describeUpdate = ${describeUpdate.toString()};
  const optInEl = document.getElementById('opt-in-toggle');
  const optInStatus = document.getElementById('opt-in-status');
  const relayEl = document.getElementById('relay-url');
  const diagEl = document.getElementById('diag-preview');
  const supportBanner = document.getElementById('support-banner');
  const reportForm = document.getElementById('report-form');
  const reportStatus = document.getElementById('report-status');
  const submitBtn = document.getElementById('submit-btn');
  const requestsList = document.getElementById('requests-list');
  const refreshBtn = document.getElementById('refresh-requests-btn');
  const detailBox = document.getElementById('request-detail');
  const detailTitle = document.getElementById('detail-title');
  const detailTimeline = document.getElementById('detail-timeline');
  const replyForm = document.getElementById('reply-form');
  const replyBody = document.getElementById('reply-body');
  const replyStatus = document.getElementById('reply-status');
  const updateStatus = document.getElementById('update-status');
  const helpFallback = document.getElementById('help-fallback');
  const helpDiscussions = document.getElementById('help-discussions');
  const helpIssues = document.getElementById('help-issues');
  const helpDiagnostics = document.getElementById('help-diagnostics');
  const helpCopyBtn = document.getElementById('help-copy-btn');
  const helpCopyStatus = document.getElementById('help-copy-status');
  const checkUpdatesBtn = document.getElementById('check-updates-btn');

  let activeSubmissionId = null;
  let updateChecking = false;
  let relayAvailable = null;

  function setRelayAvailable(available) {
    const changed = relayAvailable !== available;
    const previous = relayAvailable;
    relayAvailable = available;
    if (reportForm) reportForm.hidden = !available;
    const requestsSection = document.getElementById('requests-h')?.closest('section');
    if (requestsSection) requestsSection.hidden = !available;
    const reportHeading = document.getElementById('report-h');
    if (reportHeading) {
      reportHeading.textContent = available ? 'Report a problem' : 'Get help';
    }
    if (available && changed && previous === false) void loadRequests();
  }

  async function api(path, options) {
    const res = await fetch(path, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || ('Request failed (' + res.status + ')'));
    }
    return data;
  }

  function showHelpFallback(status) {
    if (!helpFallback) return;
    const help = status && status.help;
    if (help) {
      if (helpDiscussions && help.discussionsUrl) helpDiscussions.href = help.discussionsUrl;
      if (helpIssues && help.issuesUrl) helpIssues.href = help.issuesUrl;
      if (helpDiagnostics) helpDiagnostics.value = help.diagnosticsText || '';
    }
    helpFallback.hidden = false;
  }

  helpCopyBtn?.addEventListener('click', async () => {
    if (!helpDiagnostics) return;
    try {
      await navigator.clipboard.writeText(helpDiagnostics.value);
      if (helpCopyStatus) helpCopyStatus.textContent = 'Copied.';
    } catch {
      helpDiagnostics.select();
      if (helpCopyStatus) helpCopyStatus.textContent = 'Press Ctrl/Cmd+C to copy.';
    }
  });

  function renderDiagnostics(status, keepUpdateText) {
    if (relayEl) relayEl.textContent = status.relayUrl || '';
    if (diagEl) {
      diagEl.textContent = JSON.stringify(status.diagnostics || {}, null, 2);
    }
    if (updateStatus && status.update) {
      if (!keepUpdateText) updateStatus.textContent = describeUpdate(status.update);
    }
    if (supportBanner) {
      if (status.supportEnabled === false) {
        supportBanner.hidden = false;
        supportBanner.textContent =
          'Support relay (' + status.relayUrl + ') is not configured yet.';
        showHelpFallback(status);
        setRelayAvailable(false);
      } else {
        supportBanner.hidden = true;
        if (helpFallback) helpFallback.hidden = true;
        setRelayAvailable(true);
      }
    }
  }

  async function loadStatus(keepUpdateText) {
    try {
      const status = await api('/api/desktop/status');
      if (optInEl) optInEl.checked = status.sendErrorReports === true;
      if (optInStatus) {
        optInStatus.textContent = status.sendErrorReports
          ? 'Enabled: only redacted exceptions are sent.'
          : 'Off: no error reports are sent.';
      }
      renderDiagnostics(status, keepUpdateText);
    } catch (err) {
      if (optInStatus) optInStatus.textContent = err.message;
    }
  }

  async function loadRequests() {
    if (!requestsList || relayAvailable === false) return;
    try {
      const res = await api('/api/desktop/support/requests');
      const items = res.submissions || [];
      requestsList.textContent = '';
      if (items.length === 0) {
        requestsList.textContent = 'No support requests yet.';
        return;
      }
      for (const item of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'req-item';
        const left = document.createElement('span');
        left.textContent = (item.caseNumber ? item.caseNumber + ' — ' : '') + (item.subject || item.category);
        const right = document.createElement('span');
        right.textContent = item.status + (item.lastOutboundAt ? ' · Support replied' : '');
        btn.append(left, right);
        btn.addEventListener('click', () => openRequest(item.submissionId));
        requestsList.append(btn);
      }
    } catch (err) {
      requestsList.textContent = err.message;
    }
  }

  async function openRequest(submissionId) {
    activeSubmissionId = submissionId;
    if (!detailBox || !detailTitle || !detailTimeline) return;
    try {
      const view = await api('/api/desktop/support/requests/' + encodeURIComponent(submissionId));
      detailBox.hidden = false;
      detailTitle.textContent = (view.caseNumber || submissionId) + ' (' + view.status + ')';
      detailTimeline.textContent = '';
      for (const entry of view.timeline || []) {
        const div = document.createElement('div');
        div.className = 'msg';
        const who = entry.direction === 'outbound' ? 'Support' : 'You';
        div.textContent = who + ': ' + entry.body;
        detailTimeline.append(div);
      }
    } catch (err) {
      detailBox.hidden = false;
      detailTitle.textContent = err.message;
    }
  }

  optInEl?.addEventListener('change', async () => {
    const next = optInEl.checked;
    optInEl.disabled = true;
    try {
      const saved = await api('/api/desktop/privacy', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sendErrorReports: next }),
      });
      optInEl.checked = saved.sendErrorReports === true;
      if (optInStatus) {
        optInStatus.textContent = saved.sendErrorReports
          ? 'Enabled: only redacted exceptions are sent.'
          : 'Off: no error reports are sent.';
      }
    } catch (err) {
      optInEl.checked = !next;
      if (optInStatus) optInStatus.textContent = err.message;
    } finally {
      optInEl.disabled = false;
    }
  });

  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ mimeType: file.type, base64: String(reader.result || '') });
      reader.onerror = () => reject(new Error('Could not read screenshot'));
      reader.readAsDataURL(file);
    });
  }

  reportForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!submitBtn || !reportStatus) return;
    const category = document.getElementById('category').value;
    const subject = document.getElementById('subject').value.trim();
    const description = document.getElementById('description').value.trim();
    const fileInput = document.getElementById('screenshot');
    const file = fileInput?.files?.[0] || null;

    if (!description) {
      reportStatus.textContent = 'Please describe the problem.';
      return;
    }
    if (file && file.size > 8 * 1024 * 1024) {
      reportStatus.textContent = 'Screenshot must be 8 MiB or smaller.';
      return;
    }

    submitBtn.disabled = true;
    reportStatus.textContent = 'Sending…';
    try {
      const screenshot = file ? await readFileAsBase64(file) : undefined;
      const result = await api('/api/desktop/support/report', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          category,
          ...(subject ? { subject } : {}),
          description,
          ...(screenshot ? { screenshot } : {}),
        }),
      });
      reportStatus.textContent = 'Sent. Case ' + (result.caseNumber || result.submissionId) + '.';
      reportForm.reset();
      await loadRequests();
    } catch (err) {
      reportStatus.textContent = err.message;
      try {
        showHelpFallback(await api('/api/desktop/status'));
      } catch {
        showHelpFallback(null);
      }
    } finally {
      submitBtn.disabled = false;
    }
  });

  replyForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!activeSubmissionId || !replyBody || !replyStatus) return;
    const body = replyBody.value.trim();
    if (!body) return;
    replyStatus.textContent = 'Sending…';
    try {
      await api('/api/desktop/support/requests/' + encodeURIComponent(activeSubmissionId) + '/reply', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body }),
      });
      replyBody.value = '';
      replyStatus.textContent = 'Reply sent.';
      await openRequest(activeSubmissionId);
    } catch (err) {
      replyStatus.textContent = err.message;
    }
  });

  refreshBtn?.addEventListener('click', () => void loadRequests());
  async function runUpdateCheck() {
    if (updateChecking) return;
    updateChecking = true;
    if (checkUpdatesBtn) checkUpdatesBtn.disabled = true;
    if (updateStatus) updateStatus.textContent = 'Checking for updates…';
    try {
      const snapshot = await api('/api/desktop/updates/check', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      if (updateStatus) updateStatus.textContent = describeUpdate(snapshot);
      await loadStatus(true);
    } catch (err) {
      if (updateStatus) {
        updateStatus.textContent = 'Update check failed: ' + (err && err.message ? err.message : 'unknown error');
      }
    } finally {
      updateChecking = false;
      if (checkUpdatesBtn) checkUpdatesBtn.disabled = false;
    }
  }

  checkUpdatesBtn?.addEventListener('click', () => void runUpdateCheck());

  void loadStatus().finally(() => {
    void loadRequests();
    void runUpdateCheck();
  });
})();
`;

export const WIDGET_CSS = `.tricia-desktop-support-fab {
  display: inline-flex;
  margin: 0.75rem;
  align-items: center;
  gap: 0.35rem;
  padding: 0.4rem 0.75rem;
  border-radius: 999px;
  border: 1px solid rgba(128, 128, 128, 0.35);
  background: Canvas;
  color: CanvasText;
  font: 500 12.5px/1.2 system-ui, -apple-system, sans-serif;
  text-decoration: none;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
}
.tricia-desktop-support-fab:hover {
  border-color: currentColor;
}
`;

export const WIDGET_JS = `(() => {
  const link = document.querySelector('.tricia-desktop-support-fab');
  if (!link) return;

  let frame = null;
  const schedule = () => {
    if (frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      const main = document.getElementById('smrt-admin-shell-main') ?? document.querySelector('main');
      const shell = main?.closest('[data-smrt-component="AdminShell"]');
      // AdminShell sets data-motion after its client layout has hydrated.
      const host = main && (!shell || shell.hasAttribute('data-motion')) ? main : document.body;
      if (link.parentElement === host) return;
      if (host === main) main.prepend(link);
      else host.append(link);
    });
  };

  const start = () => {
    new MutationObserver(schedule).observe(document.body, {
      childList: true, subtree: true, attributeFilter: ['data-motion'],
    });
    schedule();
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
})();
`;

export const WIDGET_INJECT_HTML =
  '<link rel="stylesheet" href="/_desktop/widget.css" />' +
  '<a class="tricia-desktop-support-fab" href="/_desktop/support" ' +
  'title="Report a problem or manage crash reporting opt-in">Report a problem</a>' +
  '<script src="/_desktop/widget.js" defer></script>';
