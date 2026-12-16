import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { extname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export function cookbookEnabled() {
  const config = JSON.parse(readFileSync(new URL('../smrt-desktop.json', import.meta.url), 'utf8'));
  return config.runtimeFiles.includes('smrt.cookbook.json');
}

export function resolveCookbookManifests(desktop, resolveExport) {
  const load = (file) => JSON.parse(readFileSync(file, 'utf8'));
  const { dependencies } = load(join(desktop, 'package.json'));
  const manifests = [];
  for (const name of Object.keys(dependencies)) {
    if (!name.startsWith('@happyvertical/smrt-')) continue;
    const directory = join(desktop, 'node_modules', name);
    const { exports } = load(join(directory, 'package.json'));
    const exported = exports && Object.hasOwn(exports, './manifest.json');
    // The published mobile contract has no export for its generated manifest.
    // Cookbook still needs to resolve it as a dependency of smrt-users.
    if (!exported && name !== '@happyvertical/smrt-mobile-contract') continue;
    try {
      const file = exported
        ? fileURLToPath(resolveExport(`${name}/manifest.json`))
        : join(directory, 'dist/manifest.json');
      const manifest = realpathSync(file);
      const packagePath = relative(realpathSync(directory), manifest);
      if (
        isAbsolute(packagePath) ||
        packagePath === '..' ||
        packagePath.startsWith(`..${sep}`) ||
        extname(manifest) !== '.json' ||
        !lstatSync(manifest).isFile()
      ) {
        throw new Error('The manifest must be a JSON file inside its installed package');
      }
      if (!exported) {
        const metadata = load(manifest);
        if (
          metadata.moduleType !== 'smrt' ||
          metadata.packageName !== name ||
          metadata.packageVersion !== dependencies[name] ||
          Object.keys(metadata.objects ?? {}).length > 0 ||
          Object.keys(metadata.recipes ?? {}).length > 0
        ) {
          throw new Error('Expected the locked, model-free mobile contract manifest');
        }
      }
      manifests.push(manifest);
    } catch (cause) {
      const location = exported ? './manifest.json export' : 'published dist/manifest.json';
      throw new Error(`The locked SMRT package ${name} has an unavailable ${location}`, { cause });
    }
  }
  return manifests;
}
