import { readFileSync } from 'node:fs';

export function cookbookEnabled() {
  const config = JSON.parse(readFileSync(new URL('../smrt-desktop.json', import.meta.url), 'utf8'));
  return config.runtimeFiles.includes('smrt.cookbook.json');
}
