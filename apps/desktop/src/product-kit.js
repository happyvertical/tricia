import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createDesktopErrorReporter,
  createDesktopSupport,
  createMemoryOptInStore,
  createUpdateAwareness,
  normalizeRelayUrl,
} from '@happyvertical/smrt-product-kit/desktop';

export const DEFAULT_RELAY_URL = 'https://tricia.happyvertical.com';
// Tauri `latest.json` feed on the rolling `desktop-latest` prerelease. The
// GitHub `releases/latest` API ignores prereleases, so it cannot be used here.
export const DEFAULT_GITHUB_RELEASES_URL =
  'https://github.com/happyvertical/tricia/releases/download/desktop-latest/latest.json';
export const HELP_DISCUSSIONS_URL = 'https://github.com/happyvertical/tricia/discussions';
export const HELP_ISSUES_URL = 'https://github.com/happyvertical/tricia/issues/new/choose';

/**
 * Non-personal text users can paste into a GitHub issue or discussion.
 * Contains only app version, platform and update state (no paths or identity).
 */
export function buildHelpDiagnosticsText(diagnostics = {}) {
  const lines = [
    `Tricia version: ${diagnostics.appVersion ?? 'unknown'}`,
    `Platform: ${diagnostics.platform ?? 'unknown'}`,
  ];
  if (diagnostics.updateStatus) lines.push(`Update status: ${diagnostics.updateStatus}`);
  if (diagnostics.latestVersion) lines.push(`Latest version: ${diagnostics.latestVersion}`);
  return lines.join('\n');
}

/**
 * Resolve and validate the hosted relay origin from TRICIA_RELAY_URL.
 * Only https (or http for localhost/127.0.0.1/[::1]) is accepted.
 */
export function resolveRelayUrl(env = process.env) {
  const configured = typeof env.TRICIA_RELAY_URL === 'string' ? env.TRICIA_RELAY_URL.trim() : '';
  return normalizeRelayUrl(configured || DEFAULT_RELAY_URL);
}

/**
 * Resolve the GitHub Releases feed URL used by update awareness.
 */
export function resolveUpdateFeedUrl(env = process.env) {
  const configured =
    typeof env.TRICIA_UPDATE_FEED_URL === 'string' ? env.TRICIA_UPDATE_FEED_URL.trim() : '';
  return configured || DEFAULT_GITHUB_RELEASES_URL;
}

/**
 * Persistent user opt-in store for desktop error reporting.
 * Strictly off (`false`) by default and whenever the file is absent or invalid.
 */
export function createFileOptInStore({ dataDir } = {}) {
  if (!dataDir) {
    const memory = createMemoryOptInStore(false);
    return {
      isEnabled: () => memory.isEnabled(),
      setEnabled: (enabled) => {
        if (typeof enabled !== 'boolean') {
          throw new TypeError('sendErrorReports must be a boolean');
        }
        memory.set(enabled);
        return enabled;
      },
    };
  }

  const settingsPath = join(dataDir, 'privacy-settings.json');
  const tempPath = join(dataDir, 'privacy-settings.json.tmp');

  return {
    isEnabled() {
      try {
        const raw = readFileSync(settingsPath, 'utf8');
        const parsed = JSON.parse(raw);
        return (
          parsed !== null &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          parsed.sendErrorReports === true
        );
      } catch {
        return false;
      }
    },
    setEnabled(enabled) {
      if (typeof enabled !== 'boolean') {
        throw new TypeError('sendErrorReports must be a boolean');
      }
      mkdirSync(dataDir, { recursive: true });
      writeFileSync(tempPath, `${JSON.stringify({ sendErrorReports: enabled }, null, 2)}\n`, {
        mode: 0o600,
      });
      renameSync(tempPath, settingsPath);
      return enabled;
    },
  };
}

/**
 * File-backed store for the relay-minted guest support token (never a secret).
 */
export function createFileTokenStore({ dataDir } = {}) {
  if (!dataDir) {
    let token = null;
    return {
      get: () => token,
      set: (next) => {
        token = next;
      },
    };
  }

  const tokenPath = join(dataDir, 'support-guest-token.txt');
  const tempPath = join(dataDir, 'support-guest-token.txt.tmp');

  return {
    get() {
      try {
        const raw = readFileSync(tokenPath, 'utf8').trim();
        return raw || null;
      } catch {
        return null;
      }
    },
    set(next) {
      if (!next) {
        try {
          mkdirSync(dataDir, { recursive: true });
          writeFileSync(tempPath, '', { mode: 0o600 });
          renameSync(tempPath, tokenPath);
        } catch {
          // Ignore cleanup errors on guest token clear.
        }
        return;
      }
      mkdirSync(dataDir, { recursive: true });
      writeFileSync(tempPath, `${next}\n`, { mode: 0o600 });
      renameSync(tempPath, tokenPath);
    },
  };
}

/**
 * Read the latest released version from the Tauri `latest.json` feed (or a GitHub release API body).
 * Never throws; returns null when offline or unavailable.
 */
export async function fetchLatestGitHubReleaseVersion({
  feedUrl = DEFAULT_GITHUB_RELEASES_URL,
  currentVersion = '0.1.0',
  fetch: fetchImpl = globalThis.fetch,
} = {}) {
  try {
    const response = await fetchImpl(feedUrl, {
      headers: {
        accept: 'application/vnd.github+json, application/json',
        'user-agent': `Tricia-Desktop/${currentVersion}`,
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || typeof data !== 'object') return null;
    const raw =
      typeof data.version === 'string'
        ? data.version
        : typeof data.tag_name === 'string'
          ? data.tag_name
          : null;
    if (!raw) return null;
    return raw.trim().replace(/^v(?=\d)/i, '') || null;
  } catch {
    return null;
  }
}

/**
 * Deliver an already-redacted DesktopErrorReport to the hosted `apps/web` relay.
 */
export async function deliverDesktopErrorReport(relayUrl, report, fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(`${relayUrl}/api/desktop-errors`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(report),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(`Desktop error relay returned ${response.status}`);
  }
}

/**
 * Wire `@happyvertical/smrt-product-kit/desktop` for Tricia:
 * - update awareness against GitHub Releases
 * - support client talking only to the hosted relay (zero secrets)
 * - opt-in-only error reporter sending redacted exceptions to the hosted relay (zero DSN)
 */
export function createTriciaDesktopRuntime({
  currentVersion,
  platform = process.platform,
  dataDir,
  env = process.env,
  fetch: fetchImpl = globalThis.fetch,
  optInStore = createFileOptInStore({ dataDir }),
  tokenStore = createFileTokenStore({ dataDir }),
} = {}) {
  const relayUrl = resolveRelayUrl(env);
  const feedUrl = resolveUpdateFeedUrl(env);

  const update = createUpdateAwareness({
    currentVersion,
    platform,
    getLatestVersion: () =>
      fetchLatestGitHubReleaseVersion({ feedUrl, currentVersion, fetch: fetchImpl }),
  });

  const support = createDesktopSupport({
    relayUrl,
    fetch: fetchImpl,
    tokenStore,
    update,
  });

  const errors = createDesktopErrorReporter({
    optIn: optInStore,
    sink: (report) => deliverDesktopErrorReport(relayUrl, report, fetchImpl),
  });

  return {
    relayUrl,
    feedUrl,
    optInStore,
    update,
    support,
    errors,
  };
}
