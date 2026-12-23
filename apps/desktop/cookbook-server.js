import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveApplicationId } from '@happyvertical/smrt-app-runtime';
import { selectDesktopProfile } from '@happyvertical/smrt-desktop/profile';
import { launchServer } from './src/launch-server.js';

const sourceRoot = process.cwd();
const appId = resolveApplicationId({ sourceRoot, explicitId: process.env.SMRT_APP_ID });
const selected = await selectDesktopProfile({
  appId,
  sourceRoot,
  legacyDataDirectory: process.env.SMRT_DATA_DIR,
  newDirectoryName: 'cookbook-runtime',
});
process.env.SMRT_DATA_DIR = selected.dataDirectory;

if (selected.profile === 'legacy') {
  const { createLegacyHost } = await import('./src/legacy-host.js');
  launchServer(await createLegacyHost());
} else {
  const appRoot = fileURLToPath(new URL('../', import.meta.url));
  // This app has its own Help; the chapters beside it describe App Shell profiles.
  process.env.SMRT_APP_SHELL_MANUAL_DIR = join(appRoot, 'help/stock-and-orders');
  process.chdir(appRoot);
  const { createCookbookHost } = await import('./cookbook-host.js');
  launchServer(await createCookbookHost());
}
