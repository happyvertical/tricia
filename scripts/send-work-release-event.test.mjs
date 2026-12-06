import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPackagePublish,
  changelogFromBody,
  main,
  send,
  sign,
} from './send-work-release-event.mjs';

test('signature matches a known vector (openssl HMAC-SHA256 of "<ts>.<body>")', () => {
  assert.equal(
    sign('s3cret', '1700000000', Buffer.from('{"a":1}')),
    'v1=1698a50bc74d1ff1db85c4e0a5297c2ad9fdba245d5737cdb789e4cc6e098940',
  );
});

test('payload is a tricia package-publish event with version from the tag', () => {
  const body = buildPackagePublish({
    tag: 'v0.2.0',
    repo: 'happyvertical/tricia',
    releaseUrl: 'https://github.com/happyvertical/tricia/releases/tag/v0.2.0',
    body: '## What changed\n\n- Added reports\n* Fixed updater\n\n**Full Changelog**: x',
  });
  assert.deepEqual(body, {
    package: 'tricia',
    version: '0.2.0',
    releaseUrl: 'https://github.com/happyvertical/tricia/releases/tag/v0.2.0',
    changelog: ['Added reports', 'Fixed updater', '**Full Changelog**: x'],
    repo: 'happyvertical/tricia',
  });
});

test('empty release body omits the changelog; missing tag or url throws', () => {
  assert.equal(
    'changelog' in buildPackagePublish({ tag: '1.0.0', releaseUrl: 'https://x.test/r', body: '' }),
    false,
  );
  assert.throws(() => buildPackagePublish({ releaseUrl: 'https://x.test/r' }));
  assert.throws(() => buildPackagePublish({ tag: 'v1' }));
});

test('changelog respects receiver limits', () => {
  const lines = changelogFromBody(
    Array.from({ length: 100 }, () => `- ${'x'.repeat(2000)}`).join('\n'),
  );
  assert.equal(lines.length, 40);
  assert.ok(lines.every((l) => l.length <= 1000));
  const body = buildPackagePublish({
    tag: 'v1',
    releaseUrl: 'https://x.test/r',
    body: Array.from({ length: 100 }, () => `- ${'x'.repeat(2000)}`).join('\n'),
  });
  assert.ok(Buffer.byteLength(JSON.stringify(body)) < 32 * 1024);
});

test('send posts signed bytes with both headers', async () => {
  let seen;
  const status = await send({
    body: { package: 'p', version: '1' },
    secret: ' k \n',
    url: 'https://x.test/e',
    now: 1_700_000_000_000,
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return { status: 200 };
    },
  });
  assert.equal(status, 200);
  assert.equal(seen.init.headers['x-hv-release-timestamp'], '1700000000');
  assert.equal(
    seen.init.headers['x-hv-release-signature'],
    sign('k', '1700000000', seen.init.body),
  );
});

test('missing secret skips without sending', async () => {
  let called = false;
  const code = await main(['--tag', 'v1', '--release-url', 'https://x.test/r'], {}, async () => {
    called = true;
  });
  assert.equal(code, 0);
  assert.equal(called, false);
});

test('network failure warns, exits 0 and never prints the secret', async () => {
  const logs = [];
  const original = console.log;
  console.log = (...a) => logs.push(a.join(' '));
  try {
    const code = await main(
      ['--tag', 'v1', '--release-url', 'https://x.test/r'],
      { WORK_RELEASE_EVENT_SECRET: 'topsecret-value' },
      async () => {
        throw new TypeError('boom topsecret-value');
      },
    );
    assert.equal(code, 0);
  } finally {
    console.log = original;
  }
  const out = logs.join('\n');
  assert.match(out, /::warning::/u);
  assert.doesNotMatch(out, /topsecret-value/u);
});
