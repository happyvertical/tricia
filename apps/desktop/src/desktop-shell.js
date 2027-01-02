import * as linux from '@happyvertical/smrt-linux';
import * as macos from '@happyvertical/smrt-macos';
import { resolveShellCapabilities } from '@happyvertical/smrt-web';
import * as windows from '@happyvertical/smrt-windows';

// Both existing profiles run through the installed Node sidecar. The build
// is shared across targets, so check each OS offer before packaging it.
export function desktopShells() {
  const shells = new Map();
  for (const platform of [linux, macos, windows]) {
    for (const target of platform.supportedTargets) {
      const { shell } = platform.capabilities(target);
      shells.set(target, resolveShellCapabilities({ preset: 'standalone' }, shell));
    }
  }
  return shells;
}
