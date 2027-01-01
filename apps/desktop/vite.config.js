import { readFileSync } from 'node:fs';

if (process.env.TRICIA_DESKTOP_BUILD !== '1') {
  throw new Error(
    'Use pnpm build to package the Tricia application builder and compatibility adapter',
  );
}

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// The installer bundles app/build/** and nothing else from this folder, so the licence files are
// emitted into the build output: Tricia's own LICENSE and the third-party notices.
const files = {
  'licenses/LICENSE': new URL('../../LICENSE', import.meta.url),
  'licenses/SMRT-LICENSE': new URL('./builder/LICENSE', import.meta.url),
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
    ssr: 'server.js',
    outDir: 'build',
    rollupOptions: {
      // Resolve the installed runtime after profile selection. Only the trusted
      // Mac sidecar loads the packaged model installer.
      external: [
        '@happyvertical/smrt-desktop/managed-local-model',
        '@happyvertical/smrt-macos/managed-inference',
        './builder/build/embed.js',
        './builder/dist/lib/server/local-help-provider.js',
        './cookbook/handler.js',
      ],
      output: { entryFileNames: 'index.js', chunkFileNames: '[name]-[hash].js' },
    },
  },
};
