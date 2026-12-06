import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default {
  define: {
    __TRICIA_DESKTOP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    ssr: 'server.js',
    outDir: 'build',
    rollupOptions: { output: { entryFileNames: 'index.js' } },
  },
};
