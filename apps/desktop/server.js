import http from 'node:http';
import { isAbsolute, join } from 'node:path';
import { installLocalHelpProviders } from '@happyvertical/smrt-app-shell/local-help';
import {
  checkManagedLlamaRuntime,
  createOnDemandLlamaProvider,
  QWEN4_MODEL_PACK,
} from '@happyvertical/smrt-desktop/local-llama';
import { createModelBank } from '@happyvertical/smrt-desktop/model-bank';
import { createAppleFoundationModelsProvider } from '@happyvertical/smrt-inference/local-apple';
import { createDesktopRequestHandler } from './src/desktop-server.js';
import { createTriciaDesktopRuntime } from './src/product-kit.js';

const dataDir = process.env.SMRT_DATA_DIR;
const modelDataDir = dataDir && isAbsolute(dataDir) ? dataDir : undefined;
const binaryDirectory = modelDataDir ? join(modelDataDir, 'llama-runtime') : '';
const qwen = createOnDemandLlamaProvider({
  binaryDirectory,
  bank: {
    async resolveInstalled(targetId, options) {
      if (!modelDataDir) return null;
      const bank = await createModelBank({
        dataRoot: modelDataDir,
        catalog: { version: 1, packs: [QWEN4_MODEL_PACK] },
        checkRuntime: () => checkManagedLlamaRuntime(binaryDirectory),
        async downloadFile() {
          throw new Error('This build does not offer model downloads.');
        },
      });
      return bank.resolveInstalled(targetId, options);
    },
  },
});
installLocalHelpProviders([createAppleFoundationModelsProvider(), qwen], {
  blockedTargets: { [qwen.target.id]: 'qualification-required' },
});
const shell = await import('@happyvertical/smrt-app-shell/embed');
const hasDesktopSupportMenu = typeof shell.enableDesktopSupportMenu === 'function';
if (hasDesktopSupportMenu) {
  shell.enableDesktopSupportMenu();
}

const currentVersion =
  typeof __TRICIA_DESKTOP_VERSION__ === 'string'
    ? __TRICIA_DESKTOP_VERSION__
    : (process.env.npm_package_version ?? '0.1.0');

const runtime = createTriciaDesktopRuntime({
  currentVersion,
  platform: process.platform,
  dataDir,
});

const requestHandler = createDesktopRequestHandler({
  shellHandler: shell.handler,
  runtime,
  injectSupportWidget: !hasDesktopSupportMenu,
});
const server = http.createServer((req, res) => {
  Promise.resolve(requestHandler(req, res)).catch((error) => {
    void runtime.errors.captureException(error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.end('Internal server error');
    } else if (!res.writableEnded) {
      res.end();
    }
  });
});

let handlingUncaught = false;
process.on('uncaughtException', (error) => {
  if (handlingUncaught) return;
  handlingUncaught = true;
  process.stderr.write(
    `Uncaught ${error instanceof Error ? (error.stack ?? String(error)) : String(error)}\n`,
  );
  const timeout = new Promise((resolve) => setTimeout(resolve, 1500));
  Promise.race([runtime.errors.captureException(error), timeout])
    .catch(() => false)
    .finally(() => process.exit(1));
});

const host = process.env.HOST || '127.0.0.1';
const rawPort = process.env.PORT ?? '3000';
const port = Number(rawPort);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new RangeError(`Invalid PORT: ${JSON.stringify(rawPort)}`);
}

server.listen(port, host);

let shuttingDown;
function shutdown(reason) {
  shuttingDown ??= (async () => {
    const result = await shell.drain({
      reason,
      stopAccepting: () =>
        new Promise((resolve) => {
          server.close(() => resolve());
          server.closeIdleConnections?.();
        }),
    });
    await qwen.stop();
    process.exit(result.code);
  })();
  return shuttingDown;
}

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => void shutdown(signal));
}
