import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type UserConfig } from 'vite';
import { cookbookHostVite } from './src/lib/stock/generate.ts';
export default defineConfig(
  async (): Promise<UserConfig> => ({
    plugins: [
      ...(await sveltekit({
        adapter: adapter(),
        preprocess: vitePreprocess(),
      })),
      ...(await cookbookHostVite()),
    ],
  }),
);
