import { isAbsolute, join } from 'node:path';
import { installLocalHelpProviders } from '@happyvertical/smrt-app-shell/local-help';
import {
  checkManagedLlamaRuntime,
  createOnDemandLlamaProvider,
  QWEN4_MODEL_PACK,
} from '@happyvertical/smrt-desktop/local-llama';
import { createModelBank } from '@happyvertical/smrt-desktop/model-bank';
import { createAppleFoundationModelsProvider } from '@happyvertical/smrt-inference/local-apple';
import { registerManagedLocalModel } from './managed-local-model.js';

export async function createLegacyHost() {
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
  const managedModel = await registerManagedLocalModel();
  // Ask Help can use Qwen4 only where this app can download it. Without that control the choice
  // stays listed but blocked; with it, SMRT checks the platform, memory and files on each question.
  installLocalHelpProviders(
    [createAppleFoundationModelsProvider(), qwen],
    managedModel ? {} : { blockedTargets: { [qwen.target.id]: 'qualification-required' } },
  );
  const shell = await import('@happyvertical/smrt-app-shell/embed');
  const hasDesktopSupportMenu = typeof shell.enableDesktopSupportMenu === 'function';
  if (hasDesktopSupportMenu) {
    shell.enableDesktopSupportMenu({ hideFooterByDefault: true });
  }
  return {
    handler: shell.handler,
    injectSupportWidget: !hasDesktopSupportMenu,
    async shutdown(reason, stopAccepting) {
      const result = await shell.drain({ reason, stopAccepting });
      await Promise.all([qwen.stop(), managedModel?.stop()]);
      process.exit(result.code);
    },
  };
}
