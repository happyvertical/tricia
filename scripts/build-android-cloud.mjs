import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { resolveShellCapabilities } from '@happyvertical/smrt-web';

const root = resolve(import.meta.dirname, '..');
const android = join(root, 'apps/android');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

// Only the hosted endpoints come from the deployment. SMRT validates the
// cloud object and its origins before Gradle sees any of the settings.
export function cloudConfig(cloud) {
  // A packaged client alongside cloud now enables a different Android shell.
  // Share branding only, even if standalone later acquires device permissions.
  const { version, app, applicationId, icon, iconBackground } = readJson(
    join(android, 'smrt-android.json'),
  );
  return {
    version,
    app: resolve(android, app),
    applicationId,
    icon: resolve(android, icon),
    iconBackground,
    cloud,
  };
}

export function checkHostedShell(offer, combined = false) {
  const preset = combined ? 'offline-capable' : 'hosted';
  const requested = resolveShellCapabilities({ preset }, offer);
  // The resolver checks that requested features exist. This build must also
  // exclude extra surfaces such as a paired desktop or a local server.
  if (!isDeepStrictEqual(requested, offer)) {
    throw new Error(
      combined ? 'Expected the combined Android shell' : 'Expected a hosted-only Android shell',
    );
  }
}

export async function buildAndroid(prepareClient) {
  const variant = prepareClient ? 'combined' : 'cloud';
  if (process.argv.length !== 3 || process.argv[2].startsWith('-')) {
    throw new Error(`Usage: pnpm build:android:${variant} <cloud-endpoints.json>`);
  }
  const config = cloudConfig(readJson(process.argv[2]));
  // Use the pinned CLI from the workspace on every OS, including Windows.
  const host = join(root, 'node_modules/@happyvertical/smrt-android');
  const cli = join(host, readJson(join(host, 'package.json')).bin['smrt-android']);
  const stage = mkdtempSync(join(tmpdir(), 'tricia-android-cloud-'));
  try {
    if (prepareClient) {
      config.client = join(stage, 'client');
      config.media = true;
      await prepareClient(config.client, config.cloud);
    }
    writeFileSync(join(stage, 'smrt-android.json'), JSON.stringify(config), { mode: 0o600 });
    const output = join(stage, 'dist');
    const result = spawnSync(process.execPath, [cli, 'build', '--config', stage, '--out', output], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      process.exitCode = result.status ?? 1;
    } else {
      const { version } = readJson(join(config.app, 'package.json'));
      const apk = `${config.applicationId}.dev-${version}.apk`;
      const report = `${apk}.capabilities.json`;
      checkHostedShell(readJson(join(output, report)), Boolean(prepareClient));
      const destination = join(android, 'dist', variant);
      mkdirSync(destination, { recursive: true });
      for (const file of [report, apk]) {
        copyFileSync(join(output, file), join(destination, file));
      }
      console.log(join(destination, apk));
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

if (import.meta.main) await buildAndroid();
