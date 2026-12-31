import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';
import { includeCookbookProviders, resolveCookbookManifests } from './src/build-config.js';

const desktop = fileURLToPath(new URL('./', import.meta.url));
const modules = join(desktop, 'node_modules');
const cli = join(modules, '@happyvertical/smrt-cli/bin/smrt.js');
const builder = join(desktop, 'builder');

function runNode(script, args, cwd, env = process.env) {
  execFileSync(process.execPath, [script, ...args], { cwd, env, stdio: 'inherit' });
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function requireLockedDependencies(project) {
  const desktopManifest = readJson(join(desktop, 'package.json'));
  for (const [kind, required] of [
    ['dependencies', project.dependencies],
    ['optionalDependencies', project.optionalDependencies],
    ['devDependencies', project.devDependencies],
  ]) {
    const declared = desktopManifest[kind] ?? {};
    for (const name of Object.keys(required ?? {})) {
      const pinned = declared[name] ?? desktopManifest.dependencies?.[name];
      if (!pinned || !existsSync(join(modules, name, 'package.json'))) {
        throw new Error(`Declare and lock the cookbook's ${kind} package ${name} in Tricia`);
      }
      if (name.startsWith('@happyvertical/smrt-')) {
        const installed = readJson(join(modules, name, 'package.json')).version;
        if (
          pinned !== installed ||
          pinned !== desktopManifest.dependencies['@happyvertical/smrt-desktop']
        ) {
          throw new Error(`The cookbook dependency ${name} must use the locked SMRT cohort`);
        }
      }
    }
  }
}

function buildCookbook(project, env) {
  // All manifests come from this project's frozen install. The CLI must not
  // look up a newer provider, npm download, or workspace source checkout.
  const manifests = resolveCookbookManifests(desktop, import.meta.resolve);
  runNode(
    cli,
    [
      'cookbook',
      'apply',
      join(desktop, 'smrt.cookbook.json'),
      project,
      '--runtime-composition',
      '--no-install',
      '--no-registry',
      ...manifests.flatMap((file) => ['--manifests', file]),
    ],
    desktop,
    env,
  );
  const manifestPath = join(project, 'package.json');
  const manifest = includeCookbookProviders(readJson(manifestPath), desktop, manifests);
  requireLockedDependencies(manifest);
  writeFileSync(
    manifestPath,
    `${JSON.stringify({ ...manifest, name: '@tricia/cookbook', smrtNativeProfile: 'stock-market' }, null, 2)}\n`,
  );
  symlinkSync(modules, join(project, 'node_modules'), 'junction');
  runNode(join(modules, 'vite/bin/vite.js'), ['build'], project, env);
  const adapter = join(project, 'build');
  if (
    !lstatSync(join(adapter, 'handler.js')).isFile() ||
    !lstatSync(join(adapter, 'client')).isDirectory() ||
    !lstatSync(join(adapter, 'server')).isDirectory()
  ) {
    throw new Error('The cookbook build must use the SMRT adapter-node template');
  }
  return adapter;
}

const { SMRT_ROOT: _sourceCheckout, ...buildEnv } = process.env;
const build = spawnSync('pnpm', ['run', 'build'], {
  cwd: builder,
  env: buildEnv,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
if (build.error) throw build.error;
if (build.status !== 0) throw new Error('The Tricia builder build failed');

// SvelteKit names entries relative to the project. On Windows keep this
// stage on the same drive as the lockfile's node_modules.
const scratch = realpathSync(tmpdir());
const stageRoot = parse(scratch).root === parse(realpathSync(desktop)).root ? scratch : desktop;
const temp = mkdtempSync(join(stageRoot, 'tricia-desktop-build-'));
try {
  const adapter = buildCookbook(join(temp, 'cookbook'), buildEnv);
  runNode(cli, ['app', 'build'], desktop, { ...buildEnv, TRICIA_DESKTOP_BUILD: '1' });
  cpSync(adapter, join(desktop, 'build/cookbook'), { recursive: true });
} finally {
  rmSync(temp, { recursive: true, force: true });
}

// The wrapper ships build/**. The application and its worker are both built
// here from Tricia's source against the exact same frozen production tree.
const output = join(desktop, 'build/builder');
mkdirSync(output, { recursive: true });
for (const file of ['bin', 'build', 'dist', 'worker-bundle', 'package.json', 'LICENSE']) {
  cpSync(join(builder, file), join(output, file), { recursive: true });
}
