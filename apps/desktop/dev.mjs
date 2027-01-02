#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import {
  appendFileSync,
  chmodSync,
  closeSync,
  constants,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { getSystemErrorMap, isDeepStrictEqual } from 'node:util';
import { approveAccess, openAccess, stopAccess } from './dev-access.mjs';

const desktop = realpathSync(fileURLToPath(new URL('./', import.meta.url)));
const repo = resolve(desktop, '../..');
const checkoutId = createHash('sha256').update(repo).digest('hex').slice(0, 16);
const instance = process.env.TRICIA_DEV_INSTANCE ?? '';
if (instance && !/^[a-z0-9][a-z0-9-]{0,31}$/.test(instance))
  throw new Error('Invalid TRICIA_DEV_INSTANCE');
export const instanceRoot = (name) =>
  join(homedir(), '.local/state/tricia-dev', `${checkoutId}${name ? `-${name}` : ''}`);
const root = instanceRoot(instance);
const builds = join(root, 'builds');
const statePath = join(root, 'server.json');
const currentPath = join(root, 'current.json');
const lockPath = join(root, 'operation');
const logPath = join(root, 'server.log');
const profile = join(root, 'profile');
const environmentHome = join(root, 'home');
// Outside builds/, profile/ and home/, which snapshot and rollback digests cover.
const appleBridgeDirectory = join(root, 'apple-bridge');
const healthRoute = '/api/_runtime/health';
const defaultPort = 4797;
const copyMode = { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE };

const overlayPackages = {
  'template-sveltekit': [
    'dist',
    'cookbook-template',
    'template',
    'index.js',
    'template.config.js',
    'host/InferenceSettingsPage.svelte',
    'host/CookbookModelPage.svelte',
  ],
  cli: ['dist', 'bin', 'scripts', 'cookbooks'],
  chat: ['dist'],
  core: ['dist'],
  // The Mac helper's Swift source: desktop mode compiles it from the overlaid build.
  desktop: ['dist', 'wrapper/native'],
  // Bundles its own copy of the UI messages, which must match the overlaid ones.
  secrets: ['dist'],
  ui: ['dist'],
  svelte: ['dist'],
  // Every package a release branch changes belongs here, or the build quietly
  // uses its published version.
  inference: ['dist'],
  preferences: ['dist'],
  commerce: ['dist'],
  ingestion: ['dist'],
  'app-runtime': ['dist'],
  approvals: ['dist'],
};
const sourcePackage = (name) =>
  ['desktop', 'ui', 'svelte'].includes(name) ? `smrt-${name}` : name;
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const readOptional = (path) => (existsSync(path) ? readJson(path) : undefined);
const origin = (port) => `http://127.0.0.1:${port}`;
const desktopModeLine =
  'Mode: desktop (wrapper-equivalent sidecar environment, SMRT_DESKTOP_KEYCHAIN=1; browser only, not the native window)';
// Launch mode is chosen per invocation and never inherited from a stored build record.
export const withoutLaunchMode = ({ desktopMode, appleBridge, ...build }) => build;

function writeJson(path, value) {
  const pending = `${path}.new`;
  writeFileSync(pending, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  renameSync(pending, path);
}

function run(command, args, cwd) {
  execFileSync(command, args, { cwd, stdio: 'inherit' });
}

function previewRun(command, args, cwd) {
  execFileSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, RAYON_NUM_THREADS: '2', UV_THREADPOOL_SIZE: '2', GOMAXPROCS: '2' },
  });
}

function heavy(command, args, cwd) {
  const executable = process.env.PATH?.split(sep === '\\' ? ';' : ':')
    .map((directory) => join(directory, 'hv-heavy'))
    .find(existsSync);
  if (executable) run(executable, ['--local', '--', command, ...args], cwd);
  else run(command, args, cwd);
}

function safeDirectory(directory) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (realpathSync(directory) !== directory || (lstatSync(directory).mode & 0o077) !== 0) {
    throw new Error(`Development directory must be private and cannot be a symlink: ${directory}`);
  }
}

function ownsProcess(server) {
  if (!server || !Number.isSafeInteger(server.pid) || server.pid <= 0) return false;
  try {
    const command = execFileSync('ps', ['-p', String(server.pid), '-o', 'command='], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return (
      command.includes(server.marker) && command.includes(join(server.desktop, 'build/index.js'))
    );
  } catch {
    return false;
  }
}

async function health(port, marker) {
  try {
    const response = await fetch(`${origin(port)}${healthRoute}`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return false;
    const status = await response.json();
    return (
      status.status === 'ready' &&
      status.application === 'tricia' &&
      (!marker || status.instance === marker)
    );
  } catch {
    return false;
  }
}

async function stop() {
  const server = readOptional(statePath);
  if (ownsProcess(server)) {
    process.kill(server.pid, 'SIGTERM');
    for (let attempt = 0; attempt < 120 && ownsProcess(server); attempt++) await delay(250);
    if (ownsProcess(server)) throw new Error('Dev server did not stop. Inspect its private log.');
  }
  rmSync(statePath, { force: true });
}

// Data roots the desktop profile selector may choose (legacy `runtime`, cookbook `cookbook-runtime`).
const desktopDataRoots = ['runtime', 'cookbook-runtime'];
const entries = (directory) => (existsSync(directory) ? readdirSync(directory) : []);
// SMRT treats a data root with any entry as existing, and a key store with a non-dot item as holding keys.
const hasItems = (directory) => entries(directory).some((name) => !name.startsWith('.'));

/**
 * Desktop mode sets SMRT_DESKTOP_KEYCHAIN=1, which makes SMRT's vault key store use the OS
 * keychain service `smrt-vault.tricia` (the real product's) unless the data root already has
 * file custody: plain key items present and no sealed items. In that state SMRT resolves to
 * file custody before any keychain call. Refuse any profile where that is not already true.
 */
export function assertFileKeyCustody(profileDirectory) {
  const used = desktopDataRoots.filter((name) => entries(join(profileDirectory, name)).length);
  const sealed = desktopDataRoots.filter(
    (name) => entries(join(profileDirectory, `.smrt-sealed-keys-${name}`)).length,
  );
  const missing = used.filter((name) => !hasItems(join(profileDirectory, `.smrt-keys-${name}`)));
  if (!used.length || sealed.length || missing.length) {
    throw new Error(
      'Desktop mode needs a profile whose secrets key is already in its private file store and ' +
        'which has no keychain-sealed items, so the OS keychain is never used. A plain boot does ' +
        'not create that key; it appears only once a browser session exists. Next: start this ' +
        'instance without --desktop, run `access`, approve it with `approve-access <code>`, ' +
        'open the app once, run `stop`, then run `start --desktop`.',
    );
  }
}

const sha256 = (contents) => createHash('sha256').update(contents).digest('hex');
const appleBridgeSource = 'native/apple-foundation-models.swift';
const appleBridgeName = 'smrt-apple-foundation-models';
// Exactly what smrt-desktop's builder passes for the packaged helper.
export const appleBridgeArguments = [
  ...['--sdk', 'macosx', 'swiftc', '-parse-as-library', '-target', 'arm64-apple-macosx13.0'],
  ...['-O', appleBridgeSource, '-o', appleBridgeName],
];

/** The recorded helper is a private regular file with exactly the bytes that were built. */
export function verifyAppleBridge({ executable, sha256: expected }) {
  if (
    realpathSync(executable) !== executable ||
    !lstatSync(executable).isFile() ||
    sha256(readFileSync(executable)) !== expected
  ) {
    throw new Error('the compiled helper is not the one that was built');
  }
}

/**
 * Compile the packaged app's Apple Foundation Models helper from the build's own smrt-desktop
 * package. An unchanged source reuses the verified previous helper. Throws when unavailable.
 */
export function buildAppleBridge({
  desktop: app,
  directory,
  platform = process.platform,
  arch = process.arch,
  execute = execFileSync,
}) {
  if (platform !== 'darwin' || arch !== 'arm64') throw new Error('it needs an Apple silicon Mac');
  if (readJson(join(app, 'smrt-desktop.json')).appleFoundationModels !== true)
    throw new Error('this build does not enable it');
  const snapshot = realpathSync(resolve(app, '../..'));
  const source = realpathSync(
    join(app, 'node_modules/@happyvertical/smrt-desktop/wrapper', appleBridgeSource),
  );
  if (!source.startsWith(`${snapshot}${sep}`) || !lstatSync(source).isFile())
    throw new Error('its source is outside this build');
  // Hash and compile the same bytes.
  const contents = readFileSync(source);
  const sourceSha256 = sha256(contents);
  safeDirectory(directory);
  const current = join(directory, 'current');
  try {
    const record = readJson(join(current, 'record.json'));
    if (
      record.sourceSha256 === sourceSha256 &&
      isDeepStrictEqual(record.arguments, appleBridgeArguments)
    ) {
      const bridge = {
        executable: join(current, appleBridgeName),
        sha256: record.sha256,
        sourceSha256,
      };
      verifyAppleBridge(bridge);
      return bridge;
    }
  } catch {
    // Missing, damaged or altered: build it again.
  }
  const stage = mkdtempSync(join(directory, 'stage-'));
  try {
    const env = { HOME: stage };
    for (const key of ['PATH', 'TMPDIR', 'DEVELOPER_DIR'])
      if (process.env[key]) env[key] = process.env[key];
    const options = { cwd: stage, env, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' };
    try {
      // Without developer tools, xcrun itself would open an install dialog. This only reports.
      execute('/usr/bin/xcode-select', ['-p'], { ...options, timeout: 10_000 });
    } catch {
      throw new Error('no Swift toolchain is installed');
    }
    mkdirSync(join(stage, dirname(appleBridgeSource)));
    writeFileSync(join(stage, appleBridgeSource), contents, { mode: 0o600 });
    try {
      execute('/usr/bin/xcrun', appleBridgeArguments, { ...options, timeout: 180_000 });
    } catch (cause) {
      throw new Error('its Swift helper did not compile', { cause });
    }
    const output = join(stage, appleBridgeName);
    if (!existsSync(output) || !lstatSync(output).isFile())
      throw new Error('its Swift helper did not compile');
    const built = sha256(readFileSync(output));
    chmodSync(output, 0o500);
    const result = join(stage, 'result');
    mkdirSync(result, { mode: 0o700 });
    renameSync(output, join(result, appleBridgeName));
    writeJson(join(result, 'record.json'), {
      sourceSha256,
      arguments: appleBridgeArguments,
      sha256: built,
    });
    rmSync(current, { recursive: true, force: true });
    renameSync(result, current);
    const bridge = { executable: join(current, appleBridgeName), sha256: built, sourceSha256 };
    verifyAppleBridge(bridge);
    return bridge;
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

/** The Mac's built-in AI is optional: any failure is one line and an ordinary start. */
export function optionalAppleBridge(options, { log, report = console.log } = {}) {
  try {
    return buildAppleBridge(options);
  } catch (error) {
    const detail = error.cause?.stderr || error.cause?.message;
    if (log && detail) appendFileSync(log, `Mac built-in AI helper: ${detail}\n`, { mode: 0o600 });
    report(
      `Mac built-in AI not offered: ${String(error.message).split('\n')[0]}${log && detail ? '. See the private log' : ''}.`,
    );
    return undefined;
  }
}

export function launchEnvironment(
  port,
  secret,
  build,
  marker,
  { desktopMode = false, appleBridge } = {},
) {
  // Do not inherit provider credentials, production SMRT settings, user keychain, or Node hooks.
  const env = {};
  for (const key of ['PATH', 'TMPDIR', 'LANG', 'LC_ALL', 'TZ']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return {
    ...env,
    HOME: environmentHome,
    XDG_STATE_HOME: join(environmentHome, 'state'),
    XDG_DATA_HOME: join(environmentHome, 'data'),
    XDG_CONFIG_HOME: join(environmentHome, 'config'),
    XDG_CACHE_HOME: join(environmentHome, 'cache'),
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(port),
    ORIGIN: origin(port),
    SMRT_APP_ID: 'tricia',
    SMRT_PROCESS_INSTANCE: marker,
    SMRT_QA_REVISION: build.qaRevision ?? '',
    SMRT_QA_VERSION: build.qaVersion ?? '',
    SMRT_QA_BUILD_FINGERPRINT: build.qaFingerprint ?? '',
    SMRT_DATA_DIR: join(profile, 'runtime'),
    // Desktop mode gives the sidecar the wrapper's privileged signal; see assertFileKeyCustody.
    SMRT_DESKTOP_KEYCHAIN: desktopMode ? '1' : '0',
    ...(desktopMode && appleBridge && { SMRT_DESKTOP_APPLE_BRIDGE: appleBridge.executable }),
    SMRT_DESKTOP_OWNER_LINK_SECRET: secret,
    SMRT_APP_SHELL_NAME: 'Tricia',
    SMRT_APP_SHELL_THEME: 'native',
    SMRT_APP_SHELL_ACCENT: '#1a1a1a',
    SMRT_APP_SHELL_ACCENT_DARK: '#e6e6e6',
    SMRT_APP_SHELL_MANUAL_DIR: build.cwd ? 'app/help' : 'help',
  };
}

async function start(build, port, desktopMode = false) {
  const previous = readOptional(statePath);
  if (ownsProcess(previous))
    throw new Error('Dev server is already running. Use status, refresh, or stop.');
  if (desktopMode) assertFileKeyCustody(profile);
  // A successful bind probe is exclusive to our address and does not kill unrelated listeners.
  const { createServer } = await import('node:net');
  await new Promise((accept, reject) => {
    const probe = createServer().once('error', reject);
    probe.listen(port, '127.0.0.1', () => probe.close(accept));
  });
  const appleBridge = desktopMode
    ? optionalAppleBridge(
        { desktop: build.desktop, directory: appleBridgeDirectory },
        { log: logPath },
      )
    : undefined;
  const secret = randomBytes(32).toString('hex');
  const marker = `--tricia-dev-${randomBytes(16).toString('hex')}`;
  const path = join(build.desktop, 'build/index.js');
  const log = openSync(logPath, 'a', 0o600);
  try {
    // Launch only the exact helper that was built.
    if (appleBridge) verifyAppleBridge(appleBridge);
    const child = spawn(build.runtime ?? process.execPath, [path, marker], {
      detached: true,
      stdio: ['ignore', log, log],
      cwd: build.cwd ?? build.desktop,
      env: launchEnvironment(port, secret, build, marker, { desktopMode, appleBridge }),
    });
    await once(child, 'spawn');
    child.unref();
    // The mode belongs to this launch only; it is never part of a reusable build record.
    writeJson(statePath, {
      ...build,
      pid: child.pid,
      marker,
      port,
      secret,
      instanceHealth: true,
      ...(desktopMode && { desktopMode: true }),
      ...(appleBridge && { appleBridge }),
    });
  } finally {
    closeSync(log);
  }
  for (let attempt = 0; attempt < 120; attempt++) {
    if (!ownsProcess(readOptional(statePath)))
      throw new Error(`Development host exited. See ${logPath}`);
    if (await health(port, marker)) {
      console.log(
        `Tricia dev ready at ${origin(port)}${desktopMode ? `\n${desktopModeLine}` : ''}\nData: ${profile}\nPrivate log: ${logPath}`,
      );
      return;
    }
    await delay(500);
  }
  await stop();
  throw new Error(`Development host did not become healthy. See ${logPath}`);
}

function packageInstances(modules, name) {
  const store = join(modules, '.pnpm');
  return readdirSync(store)
    .map((entry) => join(store, entry, 'node_modules', '@happyvertical', `smrt-${name}`))
    .filter((directory) => existsSync(directory) && lstatSync(directory).isDirectory());
}

function explicitPath(path) {
  return (
    typeof path === 'string' &&
    path.startsWith('./') &&
    path
      .slice(2)
      .split('/')
      .every((part) => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(part) && part !== '.' && part !== '..')
  );
}

function exportTargets(value) {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length) {
    throw new Error('Prepared additive export must use explicit built file targets');
  }
  return Object.values(value).flatMap(exportTargets);
}

function verifyExportFile(directory, file, expected) {
  const path = join(directory, file);
  if (
    !/^[0-9a-f]{64}$/.test(expected ?? '') ||
    !existsSync(path) ||
    !lstatSync(path).isFile() ||
    realpathSync(path) !== join(realpathSync(directory), file) ||
    createHash('sha256').update(readFileSync(path)).digest('hex') !== expected
  ) {
    throw new Error(`Prepared additive export file is missing, escaping, or not sealed: ${file}`);
  }
}

function additiveExportFiles(name, source, manifest, installed, artifacts) {
  const { exports: proposed, ...proposedMetadata } = manifest;
  const { exports: published, ...publishedMetadata } = installed;
  if (artifacts && !isDeepStrictEqual(proposedMetadata, publishedMetadata)) {
    throw new Error(`Prepared overlay ${name} changes published package metadata`);
  }
  if (isDeepStrictEqual(proposed, published)) return [];
  const exportsChanged = () =>
    new Error(
      `Overlay ${name} changes published exports; only sealed additive subpaths are supported`,
    );
  if (
    !artifacts ||
    !published ||
    typeof published !== 'object' ||
    Array.isArray(published) ||
    !proposed ||
    typeof proposed !== 'object' ||
    Array.isArray(proposed) ||
    Object.entries(published).some(
      ([key, value]) => !Object.hasOwn(proposed, key) || !isDeepStrictEqual(value, proposed[key]),
    )
  ) {
    throw exportsChanged();
  }
  verifyExportFile(
    source,
    'package.json',
    artifacts[`packages/${sourcePackage(name)}/package.json`],
  );
  const files = new Set();
  for (const [key, value] of Object.entries(proposed)) {
    if (Object.hasOwn(published, key)) continue;
    if (!explicitPath(key)) throw exportsChanged();
    for (const target of exportTargets(value)) {
      if (!explicitPath(target) || !target.startsWith('./dist/')) throw exportsChanged();
      const file = target.slice(2);
      verifyExportFile(source, file, artifacts[`packages/${sourcePackage(name)}/${file}`]);
      files.add(file);
    }
  }
  if (!files.size) throw exportsChanged();
  return [...files];
}

export function applyOverlay(modules, smrt, names, pinned, exportArtifacts) {
  for (const name of names) {
    if (!Object.hasOwn(overlayPackages, name))
      throw new Error(`Unsupported overlay package: ${name}`);
    const source = join(smrt, 'packages', sourcePackage(name));
    const manifest = readJson(join(source, 'package.json'));
    if (manifest.name !== `@happyvertical/smrt-${name}` || manifest.version !== pinned) {
      throw new Error(`Overlay ${name} must be from the locked ${pinned} SMRT cohort`);
    }
    const entry = name === 'template-sveltekit' ? 'dist/host/generate.js' : 'dist/index.js';
    if (!existsSync(join(source, entry)))
      throw new Error(`Build SMRT ${name} before overlaying (${entry} missing)`);
    if (name === 'cli' && !existsSync(join(source, 'dist/templates/cookbook'))) {
      throw new Error('Build SMRT CLI after template changes to regenerate its embedded cookbook');
    }
    const targets = packageInstances(modules, name);
    if (!targets.length)
      throw new Error(`Overlay ${name} is missing from the private lockfile install`);
    for (const target of targets) {
      const installed = readJson(join(target, 'package.json'));
      if (installed.name !== manifest.name || installed.version !== pinned)
        throw new Error(`Overlay ${name} found a non-cohort instance`);
      const exported = additiveExportFiles(name, source, manifest, installed, exportArtifacts);
      for (const file of overlayPackages[name]) {
        const from = join(source, file);
        if (!existsSync(from))
          throw new Error(`Overlay artifact missing: ${from}. Build SMRT first.`);
        const to = join(target, file);
        rmSync(to, { recursive: true, force: true });
        cpSync(from, to, {
          ...copyMode,
          filter(path) {
            if (lstatSync(path).isSymbolicLink())
              throw new Error(`Overlay artifact cannot be a symlink: ${path}`);
            return true;
          },
        });
      }
      if (exported.length) {
        for (const file of exported)
          verifyExportFile(
            target,
            file,
            exportArtifacts[`packages/${sourcePackage(name)}/${file}`],
          );
        // Replace the private manifest inode instead of modifying the registry hardlink.
        writeJson(join(target, 'package.json'), { ...installed, exports: manifest.exports });
      }
    }
  }
}

class ArtifactValidationError extends Error {
  constructor(reason, path) {
    super(`${reason}: ${path}`);
    this.reason = reason;
  }
}

// Resolve one component at a time using the links recorded by lstat/readlink.
// A lexical path or realpath alone can miss an alias, a dangling descendant,
// or a visit to the excluded directory followed by "..".
function verifyPromotionLinks(directory, links, excludedDirectory) {
  for (const [file, target] of links) {
    const path = join(directory, file);
    let current = dirname(file);
    let remaining = target.split(sep);
    let hops = 0;
    while (remaining.length) {
      const part = remaining.shift();
      if (!part || part === '.') continue;
      current = join(current, part);
      if (current === excludedDirectory)
        throw new ArtifactValidationError(
          'Symlink points into excluded Codex temporary data',
          path,
        );
      if (current === '.' && remaining.length) continue;
      if (dirname(current) === '.' && !promotionTrees.includes(current))
        throw new ArtifactValidationError(
          `Absolute or escaping symlink in ${file.split(sep)[0]}`,
          path,
        );
      const alias = links.get(current);
      if (alias) {
        if (++hops > 40) throw new ArtifactValidationError('Too many nested symlinks', path);
        current = dirname(current);
        remaining = [...alias.split(sep), ...remaining];
      }
    }
  }
}

function artifactDigest(directory, paths, allowRelativeLinks = false, excludedDirectory) {
  const hash = createHash('sha256');
  const links = excludedDirectory ? new Map() : undefined;
  function visit(file) {
    const path = join(directory, file);
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      if (file === excludedDirectory) return;
      hash.update(JSON.stringify([file, 'directory']));
      for (const child of readdirSync(path).sort()) visit(join(file, child));
    } else if (stat.isFile()) {
      hash.update(
        JSON.stringify([file, createHash('sha256').update(readFileSync(path)).digest('hex')]),
      );
    } else if (allowRelativeLinks && stat.isSymbolicLink()) {
      const target = readlinkSync(path);
      const resolvedTarget = resolve(dirname(path), target);
      const contained = paths.some((root) => {
        const local = relative(resolve(directory, root), resolvedTarget);
        return local !== '..' && !local.startsWith(`..${sep}`) && !isAbsolute(local);
      });
      if (isAbsolute(target) || !contained) {
        const reason = excludedDirectory
          ? `Absolute or escaping symlink in ${file.split(sep)[0]}`
          : 'Snapshot symlink escapes its private build';
        throw new ArtifactValidationError(reason, path);
      }
      links?.set(file, target);
      hash.update(JSON.stringify([file, 'symlink', target]));
    } else {
      throw new ArtifactValidationError(
        'Artifact must contain ordinary files and directories',
        path,
      );
    }
  }
  for (const path of paths) visit(path);
  if (links) verifyPromotionLinks(directory, links, excludedDirectory);
  return hash.digest('hex');
}

function gitOutput(directory, args) {
  return execFileSync('git', args, { cwd: directory, maxBuffer: 64 * 1024 * 1024 });
}

function sourceRevision(overlay) {
  const base = gitOutput(overlay, ['rev-parse', 'HEAD']).toString().trim();
  const diff = gitOutput(overlay, ['diff', 'HEAD', '--binary', '--no-ext-diff']);
  const untracked = gitOutput(overlay, ['ls-files', '--others', '--exclude-standard', '-z'])
    .toString()
    .split('\0')
    .filter(Boolean)
    .sort();
  const dirty = !!(diff.length || untracked.length);
  // A dirty preview identifies the actual source state, preserving the immutable base commit separately.
  const revision = dirty
    ? createHash('sha1')
        .update(base)
        .update(diff)
        .update(artifactDigest(overlay, untracked))
        .digest('hex')
    : base;
  return { base, revision, dirty };
}

function preparedDigests(prepared, names) {
  return Object.fromEntries(
    [...new Set(names)]
      .sort()
      .map((name) => [
        name,
        artifactDigest(join(prepared, 'packages', sourcePackage(name)), [
          'package.json',
          ...overlayPackages[name],
        ]),
      ]),
  );
}

function verifyLedgerFiles(root, files) {
  if (!files || !Object.keys(files).length)
    throw new Error('Prepared provenance file hashes are missing');
  for (const [name, digest] of Object.entries(files)) {
    const path = resolve(root, name);
    const contained = relative(root, path);
    if (
      isAbsolute(name) ||
      contained === '..' ||
      contained.startsWith(`..${sep}`) ||
      !/^[0-9a-f]{64}$/.test(digest) ||
      realpathSync(path) !== path ||
      !lstatSync(path).isFile() ||
      createHash('sha256').update(readFileSync(path)).digest('hex') !== digest
    ) {
      throw new Error(`Prepared provenance file hash does not match: ${name}`);
    }
  }
}

function preparedIdentity(overlay, prepared) {
  const ledgerPath = join(prepared, 'catalog-provenance.json');
  if (!existsSync(ledgerPath)) return { source: sourceRevision(overlay) };
  const contents = readFileSync(ledgerPath);
  const ledger = JSON.parse(contents);
  const base = gitOutput(overlay, ['rev-parse', 'HEAD']).toString().trim();
  if (ledger.base_head !== base || realpathSync(ledger.source_root) !== overlay) {
    throw new Error('Prepared provenance does not identify the actual SMRT source base');
  }
  verifyLedgerFiles(overlay, ledger.source_sha256);
  verifyLedgerFiles(prepared, ledger.artifact_sha256);
  // Only files listed in the artifact provenance are relevant to this preview. Concurrent
  // build/test scratch files in the SMRT worktree must not alter the source identity.
  const files = Object.entries(ledger.source_sha256).sort(([first], [second]) =>
    first.localeCompare(second),
  );
  const paths = files.map(([name]) => name);
  const dirty = !!(
    gitOutput(overlay, ['diff', 'HEAD', '--binary', '--no-ext-diff', '--', ...paths]).length ||
    gitOutput(overlay, ['ls-files', '--others', '--exclude-standard', '-z', '--', ...paths]).length
  );
  const revision = createHash('sha1').update(base).update(JSON.stringify(files)).digest('hex');
  const publishedBase = ledger.published_base_head;
  if (publishedBase !== undefined && !/^[0-9a-f]{40}$/.test(publishedBase)) {
    throw new Error('Prepared provenance requires an exact published artifact base SHA');
  }
  return {
    source: { base, revision, dirty, scope: 'catalog-provenance', files: files.length },
    provenance: createHash('sha256').update(contents).digest('hex'),
    ...(publishedBase && { publishedBase }),
  };
}

export function sealPrepared(overlay, prepared, names) {
  const metadata = {
    ...preparedIdentity(overlay, prepared),
    packages: preparedDigests(prepared, names),
  };
  writeJson(join(prepared, 'prepared.json'), metadata);
  return metadata;
}

export function verifyPrepared(overlay, prepared, names) {
  const metadata = readJson(join(prepared, 'prepared.json'));
  const current = {
    ...preparedIdentity(overlay, prepared),
    packages: preparedDigests(prepared, names),
  };
  if (!isDeepStrictEqual(metadata, current)) {
    throw new Error(
      'Prepared development overlay changed after sealing; rebuild or reseal the matching source',
    );
  }
  return metadata;
}

function build(overlay, names, prepared, preview) {
  // Use a new build directory for each refresh. The running host and published install are untouched.
  const stage = mkdtempSync(join(builds, 'candidate-'));
  const app = join(stage, 'apps/desktop');
  try {
    const commit = gitOutput(repo, ['rev-parse', 'HEAD']).toString().trim();
    const workflow = readFileSync(join(repo, '.github/workflows/desktop.yml'), 'utf8');
    const publishedRevision = workflow.match(/desktop-consumer-build\.yml@([0-9a-f]{40})/)?.[1];
    mkdirSync(app, { recursive: true });
    cpSync(join(repo, 'LICENSE'), join(stage, 'LICENSE'));
    for (const file of [
      'package.json',
      'pnpm-lock.yaml',
      'pnpm-workspace.yaml',
      'smrt-desktop.json',
      'smrt.cookbook.json',
      'THIRD_PARTY_NOTICES.md',
      'build.mjs',
      'vite.config.js',
      'server.js',
      'cookbook-host.js',
      'stock-orders',
      'src',
      'help',
    ])
      cpSync(join(desktop, file), join(app, file), copyMode);
    const builder = join(desktop, 'builder');
    const generated = new Set([
      'build',
      'dist',
      'worker-bundle',
      '.smrt',
      '.svelte-kit',
      'node_modules',
    ]);
    cpSync(builder, join(app, 'builder'), {
      ...copyMode,
      filter: (source) => !generated.has(basename(source)),
    });
    if (gitOutput(repo, ['rev-parse', 'HEAD']).toString().trim() !== commit)
      throw new Error('Tricia HEAD changed during build snapshot creation');
    const execute = preview ? previewRun : heavy;
    execute('pnpm', ['install', '--frozen-lockfile', '--ignore-scripts'], app);
    const sealed = prepared && readFileSync(join(prepared, 'prepared.json'));
    const metadata = prepared && verifyPrepared(overlay, prepared, names);
    if (metadata && (metadata.publishedBase ?? metadata.source.base) !== publishedRevision) {
      throw new Error(
        'Prepared published artifact base must match Tricia’s pinned SMRT workflow revision',
      );
    }
    if (sealed && !isDeepStrictEqual(metadata, JSON.parse(sealed)))
      throw new Error('Prepared manifest changed during verification');
    const preparedFingerprint = sealed && createHash('sha256').update(sealed).digest('hex');
    const modules = join(app, 'node_modules');
    let exportArtifacts;
    if (metadata?.provenance) {
      const ledger = readFileSync(join(prepared, 'catalog-provenance.json'));
      if (createHash('sha256').update(ledger).digest('hex') !== metadata.provenance)
        throw new Error('Prepared provenance changed during verification');
      exportArtifacts = JSON.parse(ledger).artifact_sha256;
    }
    if (overlay)
      applyOverlay(
        modules,
        prepared || overlay,
        names,
        readJson(join(app, 'package.json')).dependencies['@happyvertical/smrt-desktop'],
        exportArtifacts,
      );
    if (prepared && !isDeepStrictEqual(metadata.packages, preparedDigests(prepared, names))) {
      throw new Error('Prepared development artifacts changed during copying');
    }
    // The development-only preview runs the ordinary package build under this Node binary.
    if (preview) previewRun(process.execPath, ['build.mjs'], app);
    else heavy('pnpm', ['build'], app);
    const smrtCommit =
      overlay &&
      execFileSync('git', ['rev-parse', 'HEAD'], { cwd: overlay, encoding: 'utf8' }).trim();
    const qaRevision =
      metadata?.publishedBase || metadata?.source.base || smrtCommit || publishedRevision;

    const qaVersion = readJson(join(app, 'package.json')).version;
    if (!/^[0-9a-f]{40}$/.test(qaRevision) || !/^\d+\.\d+\.\d+$/.test(qaVersion)) {
      throw new Error('Dev build requires a pinned revision and numeric desktop version');
    }
    return {
      desktop: app,
      commit,
      qaRevision,
      qaVersion,
      ...(smrtCommit && {
        overlay,
        smrtCommit: metadata?.source.base || smrtCommit,
        packages: names,
      }),
      ...(metadata && { prepared: metadata, preparedFingerprint }),
    };
  } catch (error) {
    rmSync(stage, { recursive: true, force: true });
    throw error;
  }
}

export function fingerprintBuild(build) {
  if (!build.prepared || build.snapshotDigest) return build;
  const preparedFingerprint = build.preparedFingerprint ?? build.qaFingerprint;
  if (!/^[0-9a-f]{64}$/.test(preparedFingerprint) || !/^[0-9a-f]{40}$/.test(build.commit)) {
    throw new Error(
      'Prepared build fingerprint requires its manifest hash and exact Tricia commit',
    );
  }
  const snapshotDigest = artifactDigest(resolve(build.desktop, '../..'), ['.'], true);
  const qaFingerprint = createHash('sha256')
    .update(
      JSON.stringify({
        triciaCommit: build.commit,
        preparedFingerprint,
        snapshotDigest,
      }),
    )
    .digest('hex');
  return { ...build, preparedFingerprint, snapshotDigest, qaFingerprint };
}

export function copyBuildSnapshot(source, destination) {
  const digest = artifactDigest(source, ['.'], true);
  cpSync(source, destination, copyMode);
  if (
    digest !== artifactDigest(destination, ['.'], true) ||
    digest !== artifactDigest(source, ['.'], true)
  ) {
    throw new Error('QA build changed during snapshot copying');
  }
  return digest;
}

const promotionTrees = ['profile', 'home'];
const codexTemp = join('home', '.codex', 'tmp');
const recoveryPath = (directory) => join(directory, 'promotion-recovery.json');

function backupFailureReason(error) {
  // File names, link targets and arbitrary error messages may contain private data.
  if (error instanceof ArtifactValidationError) return error.reason;
  return (
    getSystemErrorMap().get(error?.errno)?.[0] ??
    'could not verify or copy the stopped profile and home'
  );
}

function createPromotionBackup(directory, copy) {
  const backup = mkdtempSync(join(directory, 'before-promotion-'));
  try {
    // Codex regenerates its temporary command links. Skip only this directory
    // in the live source. Copies and restored data must match in full.
    const sourceDigest = () => artifactDigest(directory, promotionTrees, true, codexTemp);
    const digest = sourceDigest();
    const tempPath = join(directory, codexTemp);
    const filter = (path) => path !== tempPath || !lstatSync(path).isDirectory();
    for (const name of promotionTrees)
      copy(join(directory, name), join(backup, name), { ...copyMode, filter });
    if (artifactDigest(backup, promotionTrees, true) !== digest || sourceDigest() !== digest) {
      throw new ArtifactValidationError('Pre-promotion data changed during backup', directory);
    }
    writeJson(join(backup, 'complete.json'), { digest });
    return backup;
  } catch (error) {
    throw new Error(
      `Incomplete pre-promotion backup retained at ${backup}; candidate was never started. ${backupFailureReason(error)}`,
      { cause: error },
    );
  }
}

function restorePromotionBackup(directory, backup, copy, rename) {
  const recovery = recoveryPath(directory);
  let staging;
  let failed;
  const moved = [];
  const installed = [];
  try {
    staging = mkdtempSync(join(directory, 'restore-promotion-'));
    failed = mkdtempSync(join(directory, 'failed-promotion-'));
    writeJson(recovery, { backup, staging, failed });
    const { digest } = readJson(join(backup, 'complete.json'));
    if (!/^[0-9a-f]{64}$/.test(digest) || artifactDigest(backup, promotionTrees, true) !== digest) {
      throw new Error('Complete pre-promotion backup is missing or no longer matches its digest');
    }
    for (const name of promotionTrees) copy(join(backup, name), join(staging, name), copyMode);
    if (artifactDigest(staging, promotionTrees, true) !== digest)
      throw new Error('Staged recovery copy failed verification');
    // Every rename is same-filesystem and atomic. The owner host is stopped and the operation
    // lock and recovery marker prohibit opening a partial pair of data directories.
    for (const name of promotionTrees) {
      rename(join(directory, name), join(failed, name));
      moved.push(name);
    }
    for (const name of promotionTrees) {
      rename(join(staging, name), join(directory, name));
      installed.push(name);
    }
    if (artifactDigest(directory, promotionTrees, true) !== digest)
      throw new Error('Restored data failed verification');
    rmSync(recovery);
  } catch (error) {
    // Return files to their pre-restore locations where possible. Even if a reverse rename
    // fails, the marker retains all recovery paths and no host may start against partial data.
    for (const name of installed.reverse()) {
      try {
        rename(join(directory, name), join(staging, name));
      } catch {}
    }
    for (const name of moved.reverse()) {
      if (!existsSync(join(directory, name))) {
        try {
          rename(join(failed, name), join(directory, name));
        } catch {}
      }
    }
    throw new Error(
      `Promotion recovery required; host remains stopped. Pre-promotion backup: ${backup}; failed/staged data: ${failed ?? 'not created'}, ${staging ?? 'not created'}; inspect ${recovery}`,
      { cause: error },
    );
  }
  // Removing an empty staging directory is cleanup only; the verified live pair is restored.
  try {
    rmSync(staging, { recursive: true, force: true });
  } catch {}
  return failed;
}

export async function runPromotion(
  { directory, startCandidate, stopCandidate, restartPrevious },
  { copy = cpSync, rename = renameSync } = {},
) {
  if (existsSync(recoveryPath(directory))) throw new Error('Promotion recovery is already pending');
  if (!existsSync(join(directory, 'operation')))
    throw new Error('Promotion requires the exclusive development operation lock');
  let backup;
  try {
    backup = createPromotionBackup(directory, copy);
    // Install the recovery guard before any candidate can mutate owner data.
    writeJson(recoveryPath(directory), { backup, reason: 'Promotion has not completed' });
  } catch (error) {
    // No candidate ran, so the original profile remains authoritative.
    if (restartPrevious) await restartPrevious();
    if (backup)
      throw new Error(`Candidate was never started; complete backup retained at ${backup}`, {
        cause: error,
      });
    throw error;
  }
  try {
    await startCandidate();
  } catch (error) {
    try {
      await stopCandidate();
    } catch (stopError) {
      // The pre-candidate recovery guard is already durable.
      throw new Error(
        `Promotion rollback blocked: candidate could not be stopped. Complete backup retained at ${backup}.`,
        { cause: stopError },
      );
    }
    const failed = restorePromotionBackup(directory, backup, copy, rename);
    console.error(
      `Restored pre-promotion data; verified backup retained at ${backup}, failed candidate data at ${failed}.`,
    );
    if (restartPrevious) await restartPrevious();
    throw error;
  }
  rmSync(recoveryPath(directory));
  rmSync(backup, { recursive: true, force: true });
}

async function promoteFrom(sourceInstance) {
  const sourceRoot = instanceRoot(sourceInstance);
  const sourceLock = join(sourceRoot, 'operation');
  const sourceBuilds = join(sourceRoot, 'builds');
  safeDirectory(sourceRoot);
  try {
    mkdirSync(sourceLock, { mode: 0o700 });
  } catch {
    throw new Error('Source instance has an active development operation');
  }
  let stage;
  try {
    const build = withoutLaunchMode(readJson(join(sourceRoot, 'current.json')));
    const server = readJson(join(sourceRoot, 'server.json'));
    const sourceStage = resolve(build.desktop, '../..');
    if (
      dirname(sourceStage) !== sourceBuilds ||
      realpathSync(sourceStage) !== sourceStage ||
      !sourceStage.startsWith(join(sourceBuilds, 'candidate-')) ||
      build.desktop !== join(sourceStage, 'apps/desktop') ||
      build.desktop !== server.desktop ||
      build.qaFingerprint !== server.qaFingerprint ||
      build.commit !== server.commit ||
      !ownsProcess(server) ||
      !(await health(server.port, server.marker))
    ) {
      throw new Error(
        'Only the currently healthy, QA-tested private source snapshot can be promoted',
      );
    }
    stage = mkdtempSync(join(builds, 'candidate-'));
    const digest = copyBuildSnapshot(sourceStage, stage);
    if ((build.prepared || build.snapshotDigest) && digest !== build.snapshotDigest)
      throw new Error('QA build differs from its recorded fingerprint');
    return {
      ...build,
      desktop: join(stage, 'apps/desktop'),
      promotedFrom: sourceInstance,
      snapshotDigest: digest,
    };
  } catch (error) {
    if (stage) rmSync(stage, { recursive: true, force: true });
    throw error;
  } finally {
    rmSync(sourceLock, { recursive: true, force: true });
  }
}

function prune(build) {
  const keep = resolve(build.desktop, '../..');
  for (const entry of readdirSync(builds)) {
    const candidate = join(builds, entry);
    if (candidate !== keep && entry.startsWith('candidate-'))
      rmSync(candidate, { recursive: true, force: true });
  }
}

export function statusLines({ server, running, healthy, current, data = profile, log = logPath }) {
  const lines = [
    running
      ? `PID ${server.pid} ${origin(server.port)} (${healthy ? 'healthy' : 'unhealthy'})`
      : 'Stopped',
  ];
  if (running && server.desktopMode) lines.push(desktopModeLine);
  if (running && server.appleBridge)
    lines.push(`Mac built-in AI helper: ${server.appleBridge.sha256}`);
  const build = running ? server : current;
  if (build)
    lines.push(
      `Build: ${build.commit}${build.smrtCommit ? `, SMRT overlay ${build.smrtCommit} (${build.packages.join(', ')})` : ', published SMRT packages'}${build.prepared ? `, prepared source ${build.prepared.source.revision}${build.prepared.source.dirty ? ' (uncommitted changes)' : ''}` : ''}`,
    );
  if (build?.qaFingerprint)
    lines.push(
      `Build fingerprint: ${build.qaFingerprint}`,
      `Prepared overlay: ${build.preparedFingerprint ?? build.qaFingerprint}`,
      `Published artifact base: ${build.qaRevision}`,
    );
  lines.push(`Data: ${data}`, `Private log: ${log}`);
  return lines;
}

export function parseArgs(args, currentInstance = instance) {
  const [action = 'status', ...options] = args;
  if (action === 'approve-access') {
    if (options.length !== 1 || !/^[0-9a-f]{12}$/i.test(options[0]))
      throw new Error('Use approve-access with the browser pairing code');
    return { action, accessCode: options[0] };
  }
  if (
    ![
      'start',
      'refresh',
      'stop',
      'status',
      'open',
      'access',
      'access-stop',
      'seal-overlay',
      'promote',
    ].includes(action)
  )
    throw new Error(
      'Use start, refresh, stop, status, open, access, approve-access, access-stop, seal-overlay, or promote',
    );
  let overlay;
  let prepared;
  let preview = false;
  let fromInstance;
  let desktopMode = false;
  let allowDefaultInstance = false;
  const names = [];
  let port;
  for (let index = 0; index < options.length; index++) {
    const option = options[index];
    if (option === '--overlay') overlay = realpathSync(options[++index]);
    else if (option === '--prepared') prepared = realpathSync(options[++index]);
    else if (option === '--dev-preview') preview = true;
    else if (option === '--from-instance') fromInstance = options[++index];
    else if (option === '--desktop') desktopMode = true;
    else if (option === '--allow-default-instance') allowDefaultInstance = true;
    else if (option === '--package') names.push(options[++index]);
    else if (option === '--port') {
      port = Number(options[++index]);
      if (!Number.isInteger(port) || port < 1024 || port > 65535)
        throw new Error('Port must be 1024–65535');
    } else throw new Error(`Unknown option: ${option}`);
  }
  if (
    action === 'access' &&
    !overlay &&
    !prepared &&
    !preview &&
    !fromInstance &&
    !names.length &&
    !desktopMode &&
    !allowDefaultInstance
  )
    return { action, port };
  if (allowDefaultInstance && !desktopMode)
    throw new Error('--allow-default-instance only applies to --desktop');
  if (desktopMode && !['start', 'refresh'].includes(action))
    throw new Error('--desktop requires start or refresh');
  if (desktopMode && !currentInstance && !allowDefaultInstance)
    throw new Error(
      'Desktop mode is for a named TRICIA_DEV_INSTANCE; the default owner instance also needs --allow-default-instance',
    );
  if (!!overlay !== !!names.length)
    throw new Error('Use --overlay with one or more --package options');
  if (
    (overlay || port || prepared || preview) &&
    !['start', 'refresh', 'seal-overlay'].includes(action)
  )
    throw new Error('Options require start or refresh');
  if (prepared && !overlay)
    throw new Error('Prepared artifacts require the actual SMRT source checkout');
  if (preview && !prepared)
    throw new Error('Development preview requires sealed prepared artifacts');
  if (action === 'seal-overlay' && (!prepared || !overlay || port || preview))
    throw new Error('Seal requires --overlay, --prepared and explicit --package options');
  if (names.some((name) => !Object.hasOwn(overlayPackages, name)))
    throw new Error('Unknown overlay package');
  if (action === 'promote') {
    if (
      !fromInstance ||
      !/^[a-z0-9][a-z0-9-]{0,31}$/.test(fromInstance) ||
      fromInstance === currentInstance
    )
      throw new Error('Promotion requires a different named --from-instance');
  } else if (fromInstance) throw new Error('--from-instance requires promote');
  return {
    action,
    overlay,
    names,
    port,
    prepared,
    preview,
    fromInstance,
    ...(desktopMode && { desktopMode }),
  };
}

async function main() {
  const { action, overlay, names, port, prepared, preview, fromInstance, accessCode, desktopMode } =
    parseArgs(process.argv.slice(2));
  if (action === 'seal-overlay') {
    const metadata = sealPrepared(overlay, prepared, names);
    console.log(
      `Sealed SMRT development source ${metadata.source.revision}, base ${metadata.source.base}${metadata.source.dirty ? ' (uncommitted changes)' : ''}`,
    );
    return;
  }
  for (const directory of [root, builds]) safeDirectory(directory);
  if (existsSync(recoveryPath(root))) {
    const message = `Promotion recovery required. Inspect ${recoveryPath(root)} before starting another host.`;
    if (action === 'status') {
      console.log(message);
      return;
    }
    if (!['stop', 'access-stop'].includes(action)) throw new Error(message);
  } else {
    for (const directory of [profile, environmentHome]) safeDirectory(directory);
  }
  if (action === 'access') return openAccess(root, port ?? 4793);
  if (action === 'access-stop') return stopAccess(root);
  if (action === 'approve-access') return approveAccess(root, accessCode);
  if (action === 'status') {
    const server = readOptional(statePath);
    const running = ownsProcess(server);
    const healthy =
      running && (await health(server.port, server.instanceHealth ? server.marker : undefined));
    console.log(
      statusLines({ server, running, healthy, current: readOptional(currentPath) }).join('\n'),
    );
    return;
  }
  if (action === 'open') {
    const server = readOptional(statePath);
    if (!ownsProcess(server)) throw new Error('Dev server is stopped');
    const url = `${origin(server.port)}/api/_runtime/owner-link?launch=${server.secret}`;
    // The wrapper uses the same claim route. Keep the generated capability out of printed output.
    try {
      execFileSync(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { stdio: 'ignore' });
    } catch {
      throw new Error('Could not open the owner window. Check your default browser.');
    }
    return;
  }
  try {
    mkdirSync(lockPath, { mode: 0o700 });
  } catch {
    throw new Error(
      `Another dev operation holds ${lockPath}. Check the running operation before removing a stale lock.`,
    );
  }
  try {
    if (action === 'stop') return await stop();
    // Refuse before any build so an unsuitable profile costs nothing.
    if (desktopMode) assertFileKeyCustody(profile);
    const stored = readOptional(currentPath);
    const previous = stored && withoutLaunchMode(stored);
    const running = readOptional(statePath);
    const chosenPort = port ?? running?.port ?? previous?.port ?? defaultPort;
    if (action === 'start' && ownsProcess(running)) throw new Error('Dev server already running');
    const selected =
      action === 'promote'
        ? await promoteFrom(fromInstance)
        : action === 'start' && previous && !overlay
          ? previous
          : build(overlay, names, prepared, preview);
    const candidate = fingerprintBuild(selected);
    await stop();
    const startCandidate = async () => {
      await start(candidate, chosenPort, desktopMode);
      writeJson(currentPath, { ...candidate, port: chosenPort });
    };
    const restartPrevious =
      previous && previous.desktop !== candidate.desktop
        ? async () => {
            console.error('Returning to the last healthy build.');
            await start(previous, previous.port ?? chosenPort);
          }
        : undefined;
    if (action === 'promote' || restartPrevious) {
      await runPromotion({ directory: root, startCandidate, stopCandidate: stop, restartPrevious });
    } else {
      try {
        await startCandidate();
      } catch (error) {
        await stop();
        if (restartPrevious) await restartPrevious();
        throw error;
      }
    }
    prune(candidate);
  } finally {
    rmSync(lockPath, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
