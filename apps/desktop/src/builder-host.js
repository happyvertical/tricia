import { QWEN4_MODEL_PACK } from '@happyvertical/smrt-desktop/local-llama';
import { createAppleFoundationModelsProvider } from '@happyvertical/smrt-inference/local-apple';
import { registerManagedLocalModel } from './managed-local-model.js';

// One local model runs per process, so Ask Help borrows the control's. Checking it changes nothing;
// each question takes the model over once another answer has ended.
function askHelpModel(control, { target, revision }) {
  const unavailable = { state: 'unavailable', reason: 'runtime-unavailable' };
  return {
    target,
    status: async () =>
      (await control?.activate(target.id, revision)) ?? { target, readiness: unavailable },
    async complete(input) {
      const provider = await control?.selected(target.id, revision);
      if (!provider) throw new Error('Local inference is unavailable.');
      return provider.complete(input);
    },
  };
}

export async function createBuilderHost(loadLocalHelp, loadShell) {
  const { installLocalHelpProviders } = await loadLocalHelp();
  const managedModel = await registerManagedLocalModel();
  const qwen = askHelpModel(managedModel, QWEN4_MODEL_PACK);
  // Ask Help can use Qwen4 only where this app can download it. Without that control the choice
  // stays listed but blocked; with it, SMRT checks the platform, memory and files on each question.
  installLocalHelpProviders(
    [createAppleFoundationModelsProvider(), qwen],
    managedModel ? {} : { blockedTargets: { [qwen.target.id]: 'qualification-required' } },
  );
  process.env.SMRT_APP_SHELL_WORKER ??= 'bundle';
  const shell = await loadShell();
  const hasDesktopSupportMenu = typeof shell.enableDesktopSupportMenu === 'function';
  if (hasDesktopSupportMenu) {
    shell.enableDesktopSupportMenu({ hideFooterByDefault: true });
  }
  return {
    handler: shell.handler,
    injectSupportWidget: !hasDesktopSupportMenu,
    async shutdown(reason, stopAccepting) {
      const result = await shell.drain({ reason, stopAccepting });
      await managedModel?.stop();
      process.exit(result.code);
    },
  };
}
