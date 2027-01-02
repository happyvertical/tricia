import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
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
import { builderPackages } from './src/builder-packages.js';
import { desktopShells } from './src/desktop-shell.js';

desktopShells();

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

function buildCookbook(project, env) {
  // Build the existing Stock and orders profile from owned source. Its package
  // identity and provider set are part of the on-disk schema and permissions.
  const manifests = resolveCookbookManifests(desktop, import.meta.resolve);
  const { dependencies, type, version } = readJson(join(desktop, 'package.json'));
  const cohort = dependencies['@happyvertical/smrt-desktop'];
  for (const [name, pinned] of Object.entries(dependencies)) {
    if (!name.startsWith('@happyvertical/smrt-')) continue;
    if (pinned !== cohort || readJson(join(modules, name, 'package.json')).version !== cohort) {
      throw new Error(`The cookbook dependency ${name} must use the locked SMRT cohort`);
    }
  }
  const manifest = includeCookbookProviders(
    {
      name: '@tricia/cookbook',
      private: true,
      type,
      version,
      imports: { '#lib': './src/lib/index.js', '#lib/*': './src/lib/*' },
      smrtNativeProfile: 'stock-market',
      dependencies,
    },
    desktop,
    manifests,
  );
  cpSync(join(desktop, 'stock-orders'), project, { recursive: true });
  cpSync(join(desktop, 'smrt.cookbook.json'), join(project, 'smrt.cookbook.json'));
  writeFileSync(join(project, 'package.json'), JSON.stringify(manifest, null, 2));
  symlinkSync(modules, join(project, 'node_modules'), 'junction');
  runNode(join(modules, '@sveltejs/kit/svelte-kit.js'), ['sync'], project, env);
  runNode(join(modules, 'vite/bin/vite.js'), ['build'], project, env);
  runNode(join(modules, 'typescript/bin/tsc'), ['-p', 'tsconfig.json', '--noEmit'], project, env);
  const adapter = join(project, 'build');
  if (
    !lstatSync(join(adapter, 'handler.js')).isFile() ||
    !lstatSync(join(adapter, 'client')).isDirectory() ||
    !lstatSync(join(adapter, 'server')).isDirectory()
  ) {
    throw new Error('Stock and orders requires a complete adapter-node build');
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
cpSync(join(desktop, 'src', 'templates'), join(output, 'templates'), { recursive: true });
for (const file of ['bin', 'build', 'dist', 'package.json', 'LICENSE']) {
  cpSync(join(builder, file), join(output, file), { recursive: true });
}

// Leave the generic builder bundle intact. The desktop worker includes the
// product's package entries and shares a single module registry with them.
const workerStage = mkdtempSync(join(builder, '.packed-packages-'));
try {
  const worker = join(workerStage, 'worker-bundle');
  runNode(
    join(builder, 'tools/bundle-worker.mjs'),
    [
      '--packages',
      builderPackages.join(','),
      '--from',
      join(desktop, 'package.json'),
      '--outdir',
      worker,
    ],
    builder,
    buildEnv,
  );
  cpSync(worker, join(output, 'worker-bundle'), { recursive: true });
} finally {
  rmSync(workerStage, { recursive: true, force: true });
}
