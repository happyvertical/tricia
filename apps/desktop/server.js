import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveApplicationId } from '@happyvertical/smrt-app-runtime';
import { createBuilderHost } from './src/builder-host.js';
import { builderPackages } from './src/builder-packages.js';
import { launchServer } from './src/launch-server.js';
import { selectTriciaProfile } from './src/profile.js';

const sourceRoot = process.cwd();
const appId = resolveApplicationId({ sourceRoot, explicitId: process.env.SMRT_APP_ID });
const selected = await selectTriciaProfile({
  appId,
  sourceRoot,
  dataDirectory: process.env.SMRT_DATA_DIR,
});
process.env.SMRT_DATA_DIR = selected.dataDirectory;

if (selected.profile === 'builder') {
  process.env.SMRT_APP_SHELL_DOCUMENTS = '1';
  process.env.SMRT_APP_SHELL_PACKAGES = builderPackages.join(',');
  process.env.SMRT_APP_SHELL_PACKAGES_FROM = fileURLToPath(import.meta.url);
  process.env.SMRT_APP_SHELL_TEMPLATES_DIR = fileURLToPath(
    new URL('./builder/templates/', import.meta.url),
  );
  launchServer(
    await createBuilderHost(
      () => import('./builder/dist/lib/server/local-help-provider.js'),
      () => import('./builder/build/embed.js'),
    ),
  );
} else {
  const appRoot = fileURLToPath(new URL('../', import.meta.url));
  // This app has its own Help; the chapters beside it describe App Shell profiles.
  process.env.SMRT_APP_SHELL_MANUAL_DIR = join(appRoot, 'help/stock-and-orders');
  process.chdir(appRoot);
  const { createCookbookHost } = await import('./cookbook-host.js');
  launchServer(await createCookbookHost());
}
