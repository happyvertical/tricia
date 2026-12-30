import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { buildPlugin, manifests } from './package.mjs';

const example = JSON.parse(
  readFileSync(new URL('../../plugins/tricia-cloud/private.example.json', import.meta.url)),
);
// No network calls. Use the product's real domain with synthetic paths to
// exercise the review-only configuration without sending records anywhere.
const site = 'https://tricia.happyvertical.com';
const config = {
  mcpUrl: `${site}/test/mcp/remote`,
  authorizationUrl: `${site}/test/oauth/authorize`,
  tokenUrl: `${site}/test/oauth/token`,
};
const review = {
  websiteURL: site,
  supportURL: `${site}/test/support`,
  privacyPolicyURL: `${site}/test/privacy`,
  termsOfServiceURL: `${site}/test/terms`,
  demoURL: `${site}/test/demo`,
  workbookURL: `${site}/test/bakery.xlsx`,
  countries: ['CA'],
};

function temp(t) {
  const output = mkdtempSync(join(tmpdir(), 'tricia-plugin-'));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  return output;
}

test('private ZIP has only the skill, manifests and two brand assets at the expected paths', (t) => {
  const output = temp(t);
  const { folder, archive } = buildPlugin(example, { output });
  const list = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(list.sort(), [
    'assets/icon-dark.png',
    'assets/icon.png',
    'mcp.json',
    'plugin.json',
    'skills/tricia-cloud/SKILL.md',
  ]);
  const get = (file) => execFileSync('unzip', ['-p', archive, file]);
  for (const name of list) assert.deepEqual(get(name), readFileSync(join(folder, name)));
  const plugin = JSON.parse(get('plugin.json'));
  const info = plugin.extensions['com.openai'];
  assert.equal(info.review, undefined);
  assert.equal(info.publication, undefined);
  const ui = info.interface;
  assert.ok(ui.shortDescription.length <= 30 && ui.displayName.length <= 30);
  assert.equal(new Set(ui.defaultPrompt).size, 3);
  for (const prompt of ui.defaultPrompt) assert.ok(prompt.length <= 128);
  for (const key of ['composerIcon', 'composerIconDark', 'logo', 'logoDark']) {
    const png = get(ui[key].slice(2));
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20));
  }
  const skill = get(info.onboardingSkill.slice(2)).toString();
  assert.match(skill, /^---\n\n?name: tricia-cloud\ndescription: .+\n---\n/);
  assert.match(skill, /owner must inspect and apply/);
  assert.match(skill, /If no ID is available,[\s\S]*in their browser/);
  const mcp = JSON.parse(get('mcp.json'));
  assert.deepEqual(Object.keys(mcp.mcpServers), ['tricia-cloud']);
  const server = mcp.mcpServers['tricia-cloud'];
  assert.equal(server.type, 'streamable-http');
  assert.equal(server.url, example.mcpUrl);
  assert.deepEqual(server.extensions['com.openai'].auth, {
    type: 'oauth',
    authorizationUrl: example.authorizationUrl,
    tokenUrl: example.tokenUrl,
    client: { mode: 'cimd' },
    baseScopes: ['app-shell.remote'],
  });
  writeFileSync(join(folder, 'unrelated.txt'), 'do not distribute');
  const again = buildPlugin(example, { output });
  assert.notEqual(again.folder, folder);
  assert.deepEqual(readFileSync(again.archive), readFileSync(archive));
});

test('review build includes the correct prompts, workflow names and approved materials', (t) => {
  const { archive } = buildPlugin({ ...config, review }, { review: true, output: temp(t) });
  const plugin = JSON.parse(execFileSync('unzip', ['-p', archive, 'plugin.json']));
  const info = plugin.extensions['com.openai'];
  assert.deepEqual(info.publication.countries, ['CA']);
  assert.ok(info.publication.release_notes);
  assert.equal(info.review.demo_recording_url, review.demoURL);
  assert.equal(info.interface.privacyPolicyURL, review.privacyPolicyURL);
  assert.equal(info.review.commerce, false);
  const { positive, negative } = info.review.test_cases;
  assert.equal(positive.length, 5);
  assert.equal(negative.length, 3);
  assert.deepEqual(positive[1].file_attachment_urls, [review.workbookURL]);
  assert.equal(new Set([...positive, ...negative].map((item) => item.prompt)).size, 8);
  const skill = execFileSync('unzip', ['-p', archive, info.onboardingSkill.slice(2)]).toString();
  const tools = new Set(positive.flatMap((item) => item.tools_triggered.split(', ')));
  assert.deepEqual(
    tools,
    new Set([
      'get_workspace',
      'run_report',
      'start_workbook_import',
      'get_import_review',
      'revise_import',
    ]),
  );
  for (const name of tools) assert.ok(skill.includes(`\x60${name}\x60`));
});

test('reject incomplete, credential-bearing and unsafe configuration before packaging', () => {
  for (const key of Object.keys(config)) {
    for (const value of [
      null,
      1,
      '',
      'http://site.test/mcp',
      'https://localhost/mcp',
      'https://[::1]/mcp',
      'https://127.0.0.1/mcp',
      'https://operator@site.test/mcp',
      'https://site.test/mcp?key=private',
      'https://site.test/mcp#secret',
    ]) {
      assert.throws(() => manifests({ ...config, [key]: value }), /public HTTPS/);
    }
  }
  assert.throws(() => manifests({ ...config, headers: {} }), /public fields/);
  assert.throws(() => manifests({ ...config, review }), /public fields/);
  assert.throws(() => manifests(config, true));
  assert.throws(() => manifests({ ...example, review }, true));
  for (const invalid of [
    { countries: [] },
    { countries: ['GB', 'GB'] },
    { countries: ['usa'] },
    { demoURL: null },
    { workbookURL: null },
    { clientSecret: 'discard' },
  ]) {
    assert.throws(() => manifests({ ...config, review: { ...review, ...invalid } }, true));
  }
});

test('invalid configuration never echoes its contents to the terminal', (t) => {
  const file = join(temp(t), 'input.json');
  for (const value of [
    'unprintable-example',
    JSON.stringify({ ...example, mcpUrl: 'https://unprintable-example@site.test' }),
  ]) {
    writeFileSync(file, value);
    const result = spawnSync(
      process.execPath,
      [join(import.meta.dirname, 'package.mjs'), '--config', file],
      { encoding: 'utf8' },
    );
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stderr + result.stdout, /unprintable-example/);
  }
});
