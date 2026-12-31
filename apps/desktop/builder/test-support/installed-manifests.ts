import { fileURLToPath } from 'node:url';
import { ObjectRegistry } from '@happyvertical/smrt-core';
import builder from '../package.json' with { type: 'json' };

// The desktop install is one directory up. SMRT's test plugin discovers
// workspace siblings and package-root node_modules, but does not discover
// these ESM-only manifest exports from the enclosing project.
const manifestPaths = Object.keys({
  ...builder.dependencies,
  ...builder.devDependencies,
}).flatMap((name) => {
  if (!name.startsWith('@happyvertical/smrt-')) return [];
  try {
    return [fileURLToPath(import.meta.resolve(`${name}/manifest.json`))];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ERR_PACKAGE_PATH_NOT_EXPORTED') return [];
    throw error;
  }
});
ObjectRegistry.loadAllManifests({ manifestPaths });
