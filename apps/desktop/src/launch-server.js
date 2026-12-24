import http from 'node:http';
import { createDesktopRequestHandler } from './desktop-server.js';
import { createTriciaDesktopRuntime } from './product-kit.js';

export function desktopAddress() {
  const host = process.env.HOST || '127.0.0.1';
  const rawPort = process.env.PORT ?? '3000';
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new RangeError(`Invalid PORT: ${JSON.stringify(rawPort)}`);
  }
  return { host, port };
}

export function launchServer({ handler, injectSupportWidget, shutdown, authority }) {
  const { host, port } = desktopAddress();
  const currentVersion =
    typeof __TRICIA_DESKTOP_VERSION__ === 'string'
      ? __TRICIA_DESKTOP_VERSION__
      : (process.env.npm_package_version ?? '0.1.0');

  const runtime = createTriciaDesktopRuntime({
    currentVersion,
    platform: process.platform,
    dataDir: process.env.SMRT_DATA_DIR,
  });

  const requestHandler = createDesktopRequestHandler({
    shellHandler: handler,
    runtime,
    injectSupportWidget,
  });
  const server = http.createServer((req, res) => {
    if (authority && req.headers.host !== authority) {
      res.writeHead(403).end();
      return;
    }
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

  server.listen(port, host);

  let shuttingDown = false;
  function stopAccepting() {
    return new Promise((resolve) => {
      server.close(() => resolve());
      server.closeIdleConnections?.();
    });
  }
  for (const reason of ['SIGTERM', 'SIGINT']) {
    process.on(reason, () => {
      if (shuttingDown) return;
      shuttingDown = true;
      void shutdown(reason, stopAccepting);
    });
  }
}
