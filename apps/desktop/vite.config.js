import { readFileSync } from 'node:fs';
import { cookbookEnabled } from './src/build-config.js';

const composeCookbook = cookbookEnabled();
if (composeCookbook && process.env.TRICIA_COMPOSE_COOKBOOK !== '1') {
  throw new Error('Use the Tricia desktop package build script to compose the cookbook');
}

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// The installer bundles app/build/** and nothing else from this folder, so the licence files are
// emitted into the build output: Tricia's own LICENSE and the third-party notices.
const files = {
  'licenses/LICENSE': new URL('../../LICENSE', import.meta.url),
  'licenses/THIRD_PARTY_NOTICES.md': new URL('./THIRD_PARTY_NOTICES.md', import.meta.url),
};
const bundleLicenses = {
  name: 'tricia-bundle-licenses',
  generateBundle() {
    for (const [fileName, url] of Object.entries(files)) {
      this.emitFile({ type: 'asset', fileName, source: readFileSync(url) });
    }
  },
};

export default {
  plugins: [bundleLicenses],
  define: {
    __TRICIA_DESKTOP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    ssr: composeCookbook ? 'cookbook-server.js' : 'server.js',
    outDir: 'build',
    rollupOptions: {
      // Node checks the optional Desktop subpath after profile selection. Published
      // cohorts without this export still build. The cookbook adapter is staged separately.
      external: [
        '@happyvertical/smrt-desktop/managed-local-model',
        ...(composeCookbook ? ['./cookbook/handler.js'] : []),
      ],
      output: { entryFileNames: 'index.js', chunkFileNames: '[name]-[hash].js' },
    },
  },
};
