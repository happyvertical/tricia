import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const android = join(root, 'apps/android');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

// Only the hosted endpoints come from the deployment. SMRT validates the
// cloud object and its origins before Gradle sees any of the settings.
export function cloudConfig(cloud) {
  const product = readJson(join(android, 'smrt-android.json'));
  return {
    ...product,
    app: resolve(android, product.app),
    icon: resolve(android, product.icon),
    cloud,
  };
}

if (import.meta.main) {
  if (process.argv.length !== 3 || process.argv[2].startsWith('-')) {
    throw new Error('Usage: pnpm build:android:cloud <cloud-endpoints.json>');
  }
  const config = cloudConfig(readJson(process.argv[2]));
  // Use the pinned CLI from the workspace on every OS, including Windows.
  const host = join(root, 'node_modules/@happyvertical/smrt-android');
  const cli = join(host, readJson(join(host, 'package.json')).bin['smrt-android']);
  const stage = mkdtempSync(join(tmpdir(), 'tricia-android-cloud-'));
  try {
    writeFileSync(join(stage, 'smrt-android.json'), JSON.stringify(config), { mode: 0o600 });
    const result = spawnSync(
      process.execPath,
      [cli, 'build', '--config', stage, '--out', join(android, 'dist/cloud')],
      { stdio: 'inherit' },
    );
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
