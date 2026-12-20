import { isAbsolute } from 'node:path';

const planned = { label: 'Qwen3.5-4B Q4_K_M', expectedBytes: 3_413_361_504 };

/** Publish status everywhere, with native model controls restricted to wrapper sidecars. */
export async function registerManagedLocalModel() {
  // The pinned published cohort predates this export. Only absence of that exact
  // subpath is optional; a broken or incomplete managed package must fail startup.
  try {
    import.meta.resolve('@happyvertical/smrt-desktop/managed-local-model');
  } catch (error) {
    if (error?.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED') return null;
    throw error;
  }

  const { registerPackagedDesktopManagedLocalModel, registerDesktopManagedLocalModelPlan } =
    await import('@happyvertical/smrt-desktop/managed-local-model');
  if (
    process.env.SMRT_DESKTOP_KEYCHAIN !== '1' ||
    !process.env.SMRT_DESKTOP_OWNER_LINK_SECRET ||
    !isAbsolute(process.env.SMRT_DATA_DIR ?? '')
  ) {
    registerDesktopManagedLocalModelPlan(planned);
    return null;
  }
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
