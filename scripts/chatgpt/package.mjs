// The build accepts public metadata only. Never include a local checkout,
// fixtures, service credentials, reviewer credentials or .env files in the ZIP.
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { isIP } from 'node:net';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const root = resolve(import.meta.dirname, '../..');
const source = join(root, 'plugins/tricia-cloud');
const brand = join(root, 'apps/web/static/brand');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const readSource = (name) => readJson(join(source, name));
const schema = 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json';

function knownFields(record, allowed) {
  if (
    !record ||
    typeof record !== 'object' ||
    Array.isArray(record) ||
    Object.keys(record).some((key) => !allowed.includes(key))
  ) {
    throw new Error('Unexpected configuration. Only documented public fields are allowed.');
  }
}

function endpoint(value, field, reviewMode) {
  // Reject invalid inputs without echoing potentially sensitive URLs.
  const url = typeof value === 'string' && URL.parse(value);
  if (
    url?.protocol !== 'https:' ||
    value.length > 1024 ||
    url.username ||
    url.password ||
    /[?#\\\s]/.test(value) ||
    !url.hostname.includes('.') ||
    isIP(url.hostname) ||
    url.hostname.endsWith('.') ||
    /\.(local|localhost|internal)$/.test(url.hostname) ||
    (reviewMode && /\.(example|invalid|test)$|(^|\.)example\.(com|net|org)$/.test(url.hostname))
  ) {
    throw new Error(`Provide a public HTTPS ${field} without credentials, query or fragment.`);
  }
  return url.href;
}

export function manifests(config, reviewMode = false) {
  knownFields(config, [
    'mcpUrl',
    'authorizationUrl',
    'tokenUrl',
    ...(reviewMode ? ['review'] : []),
  ]);
  const url = (key) => endpoint(config[key], key, reviewMode);
  const auth = {
    type: 'oauth',
    authorizationUrl: url('authorizationUrl'),
    tokenUrl: url('tokenUrl'),
    client: { mode: 'cimd' },
    baseScopes: ['app-shell.remote'],
  };
  const server = {
    type: 'streamable-http',
    url: url('mcpUrl'),
    extensions: { 'com.openai': { auth } },
  };
  const mcp = { $schema: schema, mcpServers: { 'tricia-cloud': server } };
  const plugin = readSource('plugin.json');
  if (reviewMode) {
    const review = config.review;
    const pages = ['websiteURL', 'privacyPolicyURL', 'termsOfServiceURL', 'supportURL'];
    knownFields(review, [...pages, 'demoURL', 'workbookURL', 'countries']);
    const { countries } = review;
    if (
      !Array.isArray(countries) ||
      !countries.length ||
      countries.some((item) => typeof item !== 'string' || !/^[A-Z]{2}$/.test(item)) ||
      new Set(countries).size !== countries.length
    ) {
      throw new Error('Specify the approved markets as distinct two-letter country codes.');
    }
    const metadata = plugin.extensions['com.openai'];
    for (const key of pages) metadata.interface[key] = endpoint(review[key], key, true);
    metadata.review = readSource('review.json');
    metadata.review.demo_recording_url = endpoint(review.demoURL, 'demoURL', true);
    metadata.review.test_cases.positive[1].file_attachment_urls = [
      endpoint(review.workbookURL, 'workbookURL', true),
    ];
    metadata.publication = {
      countries,
      release_notes:
        'Connect an owner account, review a product and sales workbook, and read current reports.',
    };
  }
  return { plugin, mcp };
}

export function buildPlugin(config, { review = false, output = join(root, 'dist/chatgpt') } = {}) {
  const { plugin, mcp } = manifests(config, review);
  mkdirSync(output, { recursive: true });
  // Always create a new archive. Updating an old ZIP can keep stale entries.
  const dir = mkdtempSync(join(resolve(output), review ? 'review-' : 'private-'));
  const folder = join(dir, plugin.name);
  const archive = join(dir, `${plugin.name}-${plugin.version}.zip`);
  const skill = 'skills/tricia-cloud/SKILL.md';
  const files = ['plugin.json', 'mcp.json', skill, 'assets/icon.png', 'assets/icon-dark.png'];
  try {
    mkdirSync(join(folder, 'skills/tricia-cloud'), { recursive: true });
    mkdirSync(join(folder, 'assets'));
    writeFileSync(join(folder, 'plugin.json'), `${JSON.stringify(plugin, null, 2)}\n`);
    writeFileSync(join(folder, 'mcp.json'), `${JSON.stringify(mcp, null, 2)}\n`);
    const workflow = readFileSync(join(source, skill), 'utf8');
    writeFileSync(join(folder, skill), workflow.replace(/^---\n\n/, '---\n'));
    copyFileSync(join(brand, 'tricia-icon-light.png'), join(folder, 'assets/icon.png'));
    copyFileSync(join(brand, 'tricia-icon-dark.png'), join(folder, 'assets/icon-dark.png'));
    for (const name of files) {
      const path = join(folder, name);
      chmodSync(path, 0o644);
      utimesSync(path, 946684800, 946684800);
    }
    execFileSync('zip', ['-Xq', archive, ...files], {
      cwd: folder,
      env: { PATH: process.env.PATH, TZ: 'UTC' },
    });
    return { folder, archive };
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({
      options: { config: { type: 'string' }, review: { type: 'boolean' } },
    });
    if (!values.config)
      throw new Error('Usage: node scripts/chatgpt/package.mjs --config FILE [--review]');
    let config;
    try {
      config = readJson(values.config);
    } catch {
      throw new Error('Cannot read the public JSON configuration.');
    }
    const { folder, archive } = buildPlugin(config, { review: values.review });
    console.log(folder);
    console.log(archive);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
