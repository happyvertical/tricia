import { cpSync, lstatSync, mkdirSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

function requireType(path, type) {
  if (!lstatSync(path)[type]()) throw new Error(`Unexpected input type: ${path}`);
}

// The bundler only ships regular files and directories. Reject loose build
// inputs here so copying the adapter cannot capture a different project.
function checkBuildTree(root) {
  requireType(root, 'isDirectory');
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      checkBuildTree(join(root, entry.name));
    } else if (!entry.isFile()) {
      throw new Error(`Unexpected build entry: ${join(root, entry.name)}`);
    }
  }
}

export function assembleBuildProof({ desktop, cookbook, output }) {
  const legacyRoot = realpathSync(desktop);
  const cookbookRoot = realpathSync(cookbook);
  const target = resolve(output);
  const stage = join(realpathSync(dirname(target)), basename(target));
  for (const input of [legacyRoot, cookbookRoot]) {
    const pathToStage = relative(input, stage);
    const isOutside =
      isAbsolute(pathToStage) || pathToStage === '..' || pathToStage.startsWith(`..${sep}`);
    if (!isOutside) {
      throw new Error('Use a new staging directory outside both input projects');
    }
  }

  const legacyBuild = join(legacyRoot, 'build');
  requireType(join(legacyBuild, 'index.js'), 'isFile');
  const adapter = join(cookbookRoot, 'build');
  requireType(join(adapter, 'handler.js'), 'isFile');
  requireType(join(adapter, 'client'), 'isDirectory');
  requireType(join(adapter, 'server'), 'isDirectory');
  const document = join(cookbookRoot, 'smrt.cookbook.json');
  requireType(document, 'isFile');
  checkBuildTree(legacyBuild);
  checkBuildTree(adapter);
  // A legacy tree occupying this namespace cannot be combined unambiguously.
  if (readdirSync(legacyBuild).includes('cookbook')) {
    throw new Error('Legacy build already occupies build/cookbook');
  }

  mkdirSync(stage, { mode: 0o700 });
  try {
    const stageBuild = join(stage, 'build');
    cpSync(legacyBuild, stageBuild, { recursive: true });
    cpSync(adapter, join(stageBuild, 'cookbook'), { recursive: true });
    cpSync(document, join(stage, 'smrt.cookbook.json'));
  } catch (error) {
    rmSync(stage, { recursive: true, force: true });
    throw error;
  }
}
