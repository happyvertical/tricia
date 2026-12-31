import { defineConfig } from 'vitest/config';
import base, { PROVIDER_MOCK_TESTS } from './vitest.config.ts';

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    // These fixtures replace the provider at the SDK boundary. Their tracked
    // client must be in the mock graph, alongside Chat and Inference.
    server: { deps: { inline: [/@happyvertical\/smrt-(chat|core|inference)/] } },
    include: PROVIDER_MOCK_TESTS,
    exclude: ['**/node_modules/**'],
  },
});
