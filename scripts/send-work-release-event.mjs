#!/usr/bin/env node
// Sends a signed `package-publish` release event to HappyVertical Work so a
// social post draft lands in the owner's approval queue. Contract:
// happyvertical.com docs/work/runbook.md, "Release-event ingest"
// (POST /api/public/release-events). Mirrors smrt's sender.
//
//   node scripts/send-work-release-event.mjs --tag v0.1.0 \
//     --repo happyvertical/tricia \
//     --release-url https://github.com/happyvertical/tricia/releases/tag/v0.1.0
//
// Environment: WORK_RELEASE_EVENT_SECRET (required to send), RELEASE_BODY (the
// release notes), WORK_RELEASE_EVENT_URL (optional, defaults to production).
//
// Never fails the caller: a missing secret skips with a notice, a failed POST
// warns, and the exit code is always 0. The secret and signature are never
// printed. Dependency-free.
import { createHmac } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const DEFAULT_URL = 'https://work.happyvertical.com/api/public/release-events';
export const PRODUCT = 'tricia';
// Receiver limits (apps/work-web/src/lib/server/release-events.ts).
const MAX_BODY_BYTES = 28 * 1024; // receiver caps at 32 KiB
const MAX_CHANGELOG = 40;
const MAX_LINE = 1000;
const TIMEOUT_MS = 15_000;

/** `<timestamp>.<raw body>` HMAC-SHA256, hex, prefixed `v1=`. */
export function sign(secret, timestamp, rawBody) {
  return `v1=${createHmac('sha256', secret).update(`${timestamp}.`, 'utf8').update(rawBody).digest('hex')}`;
}

/** Changelog lines from a release body: bullets and prose, minus headings and blanks. */
export function changelogFromBody(body) {
  const lines = [];
  for (const raw of String(body ?? '').split(/\r?\n/u)) {
    const line = raw.replace(/^\s*(?:[-*+]|\d+\.)\s+/u, '').trim();
    if (!line || line.startsWith('#') || /^full changelog:/iu.test(line)) continue;
    if (lines.length >= MAX_CHANGELOG) break;
    lines.push(line.slice(0, MAX_LINE));
  }
  return lines;
}

/** `package-publish` body; the version is the tag without a leading `v`. */
export function buildPackagePublish({ tag, repo, releaseUrl, body }) {
  const version = String(tag ?? '')
    .trim()
    .replace(/^v(?=\d)/u, '');
  if (!version) throw new Error('--tag is required');
  if (!releaseUrl) throw new Error('--release-url is required');
  const event = { package: PRODUCT, version, releaseUrl };
  const changelog = changelogFromBody(body);
  if (changelog.length) event.changelog = changelog;
  if (repo) event.repo = repo;
  // Trim the changelog until the body fits the receiver's size limit.
  while (Buffer.byteLength(JSON.stringify(event)) > MAX_BODY_BYTES && event.changelog?.length) {
    event.changelog.pop();
  }
  return event;
}

export async function send({ body, secret, url, now = Date.now(), fetchImpl = fetch }) {
  const rawBody = Buffer.from(JSON.stringify(body), 'utf8');
  const timestamp = String(Math.floor(now / 1000));
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hv-release-timestamp': timestamp,
      'x-hv-release-signature': sign(secret.trim(), timestamp, rawBody),
    },
    body: rawBody,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return response.status;
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[++i];
  }
  return out;
}

export async function main(argv = process.argv.slice(2), env = process.env, fetchImpl = fetch) {
  const args = parseArgs(argv);
  const secret = env.WORK_RELEASE_EVENT_SECRET?.trim();
  if (!secret) {
    console.log('::notice::WORK_RELEASE_EVENT_SECRET is not set; skipping Work release event.');
    return 0;
  }
  const url = env.WORK_RELEASE_EVENT_URL?.trim() || DEFAULT_URL;
  try {
    const body = buildPackagePublish({
      tag: args.tag,
      repo: args.repo,
      releaseUrl: args['release-url'],
      body: env.RELEASE_BODY,
    });
    const status = await send({ body, secret, url, fetchImpl });
    if (status >= 200 && status < 300) {
      console.log(`Work release event accepted (HTTP ${status}).`);
    } else {
      console.log(`::warning::Work release event was not accepted (HTTP ${status}).`);
    }
  } catch (error) {
    // Name only: never the request, which carries the signature.
    console.log(`::warning::Work release event failed: ${error?.name ?? 'error'}.`);
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main();
}
