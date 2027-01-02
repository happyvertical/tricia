import { isAbsolute } from 'node:path';

const planned = { label: 'Qwen3.5-4B Q4_K_M', expectedBytes: 3_413_361_504 };

/** Publish status everywhere, with native model controls restricted to wrapper sidecars. */
export async function registerManagedLocalModel() {
  // The packaged download pins a Darwin runtime. Other targets and browser
  // sessions share the informational plan without loading the installer.
  if (
    process.platform !== 'darwin' ||
    process.env.SMRT_DESKTOP_KEYCHAIN !== '1' ||
    !process.env.SMRT_DESKTOP_OWNER_LINK_SECRET ||
    !isAbsolute(process.env.SMRT_DATA_DIR ?? '')
  ) {
    const { registerDesktopManagedLocalModelPlan } = await import(
      '@happyvertical/smrt-desktop/managed-local-model'
    );
    registerDesktopManagedLocalModelPlan(planned);
    return null;
  }
  const { registerPackagedDesktopManagedLocalModel } = await import(
    '@happyvertical/smrt-macos/managed-inference'
  );
  const { downloadVerifiedFile, VerifiedDownloadError } = await import(
    '@happyvertical/files/download'
  );
  return registerPackagedDesktopManagedLocalModel({
    downloadFile: downloadVerifiedFile,
    isDownloadIntegrityError: (error) =>
      error instanceof VerifiedDownloadError &&
      (error.code === 'digest-mismatch' || error.code === 'size-mismatch'),
    planned,
  });
}
