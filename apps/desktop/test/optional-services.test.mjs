import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const desktopDir = fileURLToPath(new URL('../', import.meta.url));
const config = JSON.parse(readFileSync(join(desktopDir, 'smrt-desktop.json'), 'utf8'));

// Tricia needs no cloud. The hosted vault and the phone relay are optional
// services that do not exist yet, so the product file names neither and the
// bundler passes no address for them to the app.
describe('optional hosted services', () => {
  it('configures no vault relay, so backup offers a folder only', () => {
    assert.equal(Object.hasOwn(config, 'vault'), false);
  });

  it('configures no phone relay, so phone access stays on the home network or a tailnet', () => {
    assert.equal(Object.hasOwn(config, 'relay'), false);
  });

  it('never sets a vault, relay or phone port address from its own entry files', () => {
    const sources = [
      'server.js',
      'cookbook-host.js',
      ...readdirSync(join(desktopDir, 'src'), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(desktopDir, join(entry.parentPath, entry.name))),
    ];
    for (const file of sources) {
      assert.doesNotMatch(
        readFileSync(join(desktopDir, file), 'utf8'),
        /SMRT_APP_SHELL_(VAULT_URL|RELAY_URL|RELAY_CA_FILE|PHONE_PORT)/,
        file,
      );
    }
  });

  it('acknowledges the lazy imports the app shell reaches through smrt-cli', () => {
    for (const expected of [
      { from: '@happyvertical/smrt-scanner', specifier: 'oxc-parser' },
      { from: '@googleapis/drive', specifier: 'googleapis-common' },
    ]) {
      assert.ok(
        config.acknowledgedDynamicImports.some(
          (entry) => entry.from === expected.from && entry.specifier === expected.specifier,
        ),
        `${expected.from} -> ${expected.specifier}`,
      );
    }
  });
});
