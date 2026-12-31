import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { smrtVitestPlugin } from '@happyvertical/smrt-vitest';

const smrtVitestSetupPath = fileURLToPath(import.meta.resolve('@happyvertical/smrt-vitest/setup'));

export const INTEGRATION_TESTS = 'src/**/*.integration.test.ts';
export const PROVIDER_MOCK_TESTS = [
  'src/lib/server/assistant/blank-setup.test.ts',
  'src/lib/server/assistant/managed-fallback.test.ts',
];

export default defineConfig({
  plugins: [smrtVitestPlugin({ setupFile: smrtVitestSetupPath })],
  resolve: {
    // SvelteKit's `#lib`, for the route modules under test.
    alias: { '#lib': fileURLToPath(new URL('./src/lib', import.meta.url)) },
  },
  test: {
    globals: true,
    environment: 'node',
    // Keep the installed packages that construct SDK clients in Vitest's
    // module graph so the test provider mocks also apply to nested imports.
    server: {
      deps: {
        inline: [
          /@happyvertical\/smrt-(chat|inference)/,
          /@happyvertical\/smrt-vitest\/dist\/minimal-row/,
        ],
      },
    },
    include: ['src/**/*.test.ts', 'src/**/*.spec.ts'],
    // Component tests run under vitest.dom.config.ts (jsdom + Svelte).
    exclude: [
      '**/node_modules/**',
      'src/**/*.dom.test.ts',
      'src/packed-start.test.ts',
      // Real worker and server boots: vitest.integration.config.ts
      // (`pnpm test:integration`), its own CI unit (#6348). The PGlite pass
      // keeps them (vitest.pglite.config.ts).
      INTEGRATION_TESTS,
      ...PROVIDER_MOCK_TESTS,
      // The engine on a database server: PGlite and, in CI, a real server,
      // from `pnpm test:postgres` (vitest.postgres.config.ts), once.
      'src/engine/postgres-server.test.ts',
      'src/engine/postgres-drafts.test.ts',
      'src/engine/portable-export-postgres.test.ts',
      'src/engine/postgres-claim-connection.test.ts',
      'src/engine/runtime-rls.postgres.test.ts',
      'src/engine/store-in-swap.test.ts',
      'src/lib/server/storage-metering-postgres.test.ts',
      'src/lib/server/hosted-inference-postgres.test.ts',
      'src/lib/server/migrate-schema.postgres.test.ts',
      'src/engine/postgres-feed-stream.test.ts',
    ],
    setupFiles: [smrtVitestSetupPath, 'test-support/installed-manifests.ts'],
    testTimeout: 60000,
    hookTimeout: 60000,
    fileParallelism: false,
    pool: 'forks',
  },
});
