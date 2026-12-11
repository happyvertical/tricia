import http from 'node:http';
import { installLocalHelpProvider } from '@happyvertical/smrt-app-shell/local-help';
import { createAppleFoundationModelsProvider } from '@happyvertical/smrt-inference/local-apple';
import { createDesktopRequestHandler } from './src/desktop-server.js';
import { createTriciaDesktopRuntime } from './src/product-kit.js';

installLocalHelpProvider(createAppleFoundationModelsProvider());
const { drain, handler: shellHandler } = await import('@happyvertical/smrt-app-shell/embed');

const currentVersion =
  typeof __TRICIA_DESKTOP_VERSION__ === 'string'
    ? __TRICIA_DESKTOP_VERSION__
    : (process.env.npm_package_version ?? '0.1.0');

const runtime = createTriciaDesktopRuntime({
  currentVersion,
  platform: process.platform,
  dataDir: process.env.SMRT_DATA_DIR,
});

const requestHandler = createDesktopRequestHandler({ shellHandler, runtime });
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
    const result = await drain({
      reason,
      stopAccepting: () =>
        new Promise((resolve) => {
          server.close(() => resolve());
          server.closeIdleConnections?.();
        }),
    });
    process.exit(result.code);
  })();
  return shuttingDown;
}

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => void shutdown(signal));
}
