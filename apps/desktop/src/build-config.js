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
    if (!exports || !Object.hasOwn(exports, './manifest.json')) continue;
    try {
      const manifest = realpathSync(fileURLToPath(resolveExport(`${name}/manifest.json`)));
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
      manifests.push(manifest);
    } catch (cause) {
      throw new Error(`The locked SMRT package ${name} has an unavailable ./manifest.json export`, {
        cause,
      });
    }
  }
  return manifests;
}

// Recipe providers used by the Planner library and the Stock and orders cookbook.
// The stock-only CLI scaffold does not declare providers used by other choices.
const cookbookProviders = [
  'commerce',
  'events',
  'expenses',
  'inventory',
  'ledgers',
  'products',
  'profiles',
  'projects',
  'reports',
  'timesheets',
].map((name) => `@happyvertical/smrt-${name}`);

export function includeCookbookProviders(project, desktop, manifests) {
  const load = (file) => JSON.parse(readFileSync(file, 'utf8'));
  const { dependencies: locked } = load(join(desktop, 'package.json'));
  const byPackage = new Map(
    manifests.map(load).map((manifest) => [manifest.packageName, manifest]),
  );
  const dependencies = { ...project.dependencies };
  const providers = new Set(cookbookProviders);
  const version = locked['@happyvertical/smrt-desktop'];
  for (const name of providers) {
    const manifest = byPackage.get(name);
    if (
      !manifest ||
      !locked[name] ||
      locked[name] !== version ||
      manifest.packageVersion !== version
    ) {
      throw new Error(
        `The cookbook provider ${name} must have a public manifest in the locked SMRT cohort`,
      );
    }
    dependencies[name] = locked[name];
    for (const dependency of manifest.smrtDependencies ?? []) providers.add(dependency);
  }
  return { ...project, dependencies };
}
