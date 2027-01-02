import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { buildAndroid } from './build-android-cloud.mjs';

const apps = resolve(import.meta.dirname, '../apps');

// Changing the site or sign-in destination must not reveal an earlier site's
// notebook. A version bump or a different callback timeout is still the same site.
export function notebookId({ home, signIn, authorization, callback }) {
  return createHash('sha256')
    .update(JSON.stringify([home, signIn, authorization, callback]))
    .digest('hex');
}

export async function prepareCapture(directory, cloud) {
  mkdirSync(directory);
  for (const file of ['index.html', 'capture.css']) {
    copyFileSync(join(apps, 'capture', file), join(directory, file));
  }
  copyFileSync(join(apps, 'web/static/brand/tricia-face.svg'), join(directory, 'tricia.svg'));
  await build({
    entryPoints: [join(apps, 'capture/capture.js')],
    bundle: true,
    minify: true,
    platform: 'browser',
    target: 'chrome100',
    outfile: join(directory, 'capture.js'),
    define: { __TRICIA_NOTEBOOK__: JSON.stringify(notebookId(cloud)) },
  });
}

if (import.meta.main) await buildAndroid(prepareCapture);
