import { desktopAddress } from './src/launch-server.js';
import { registerManagedLocalModel } from './src/managed-local-model.js';

export async function createCookbookHost() {
  const { host, port } = desktopAddress();
  const authority = `${host}:${port}`;
  const origin = `http://${authority}`;
  if (host !== '127.0.0.1' || port === 0 || process.env.ORIGIN !== origin) {
    throw new Error('The cookbook requires its assigned desktop loopback origin');
  }

  process.env.BODY_SIZE_LIMIT = String(64 * 1024 * 1024);
  process.env.SMRT_DESKTOP_SUPPORT_MENU = '1';
  const managedModel = await registerManagedLocalModel();
  const { handler } = await import('./cookbook/handler.js');
  if (typeof handler !== 'function')
    throw new Error('The cookbook adapter does not export a handler');
  return {
    authority,
    handler,
    injectSupportWidget: false,
    async shutdown(signal, stopAccepting) {
      // Let adapter-node finish its normal application lifecycle after requests drain.
      setTimeout(() => process.exit(1), 9_000).unref();
      await stopAccepting();
      await managedModel?.stop();
      process.emit('sveltekit:shutdown', signal);
    },
  };
}
