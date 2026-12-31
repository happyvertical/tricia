import { lstat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { selectDesktopProfile } from '@happyvertical/smrt-desktop/profile';

async function exists(path) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (error?.code === 'ENOENT') return false;
    throw error;
  }
}

export async function selectTriciaProfile({ appId, sourceRoot, dataDirectory }) {
  if (!dataDirectory || !isAbsolute(dataDirectory)) {
    throw new Error('Tricia requires an absolute desktop data directory');
  }

  const newDirectoryName = 'cookbook-runtime';
  const parent = dirname(dataDirectory);
  const marker = join(parent, `.${basename(dataDirectory)}-profile-v1.json`);
  if (await exists(marker)) {
    const selected = await selectDesktopProfile({
      appId,
      sourceRoot,
      legacyDataDirectory: dataDirectory,
      newDirectoryName,
    });
    return {
      profile: selected.profile === 'new' ? 'cookbook' : 'builder',
      dataDirectory: selected.dataDirectory,
    };
  }

  if (await exists(join(parent, newDirectoryName))) {
    throw new Error('Tricia found a Cookbook directory without its desktop profile record');
  }

  // App-runtime validates the wrapper's original runtime path.
  return { profile: 'builder', dataDirectory };
}
