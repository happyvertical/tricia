import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import adapterNode from '@sveltejs/adapter-node';
import adapterStatic from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// Match @happyvertical/smrt-product-kit/support's 14 MiB cap (above adapter-node's
// 512 KiB default) so desktop screenshot problem reports are not rejected as 413/500.
const DEFAULT_BODY_SIZE_LIMIT = 15 * 1024 * 1024;
const nodeAdapter = adapterNode();

// TRICIA_STATIC=1 builds a fully prerendered bundle for S3 + CloudFront
// (desktop-first launch). Server-only routes (api/*, healthz) are skipped.
const isStatic = process.env.TRICIA_STATIC === '1';
const staticAdapter = adapterStatic({
  pages: 'build',
  assets: 'build',
  strict: false,
  fallback: '404.html',
});

export default defineConfig({
  plugins: [
    sveltekit({
      preprocess: vitePreprocess(),
      adapter: isStatic
        ? staticAdapter
        : {
            ...nodeAdapter,
            async adapt(builder) {
              await nodeAdapter.adapt(builder);
              const outDir = 'build';
              const entry = join(outDir, 'index.js');
              const serverEntry = join(outDir, 'server-start.js');
              const existing = await readFile(entry, 'utf8');
              if (!existing.includes('BODY_SIZE_LIMIT')) {
                await rename(entry, serverEntry);
                await writeFile(
                  entry,
                  `process.env.BODY_SIZE_LIMIT ??= '${DEFAULT_BODY_SIZE_LIMIT}';\nawait import('./server-start.js');\n`,
                );
              }
            },
          },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
});
