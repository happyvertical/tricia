import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (route: string) =>
  readFileSync(new URL(`../routes/${route}/+page.svelte`, import.meta.url), 'utf8');

describe('info pages', () => {
  it('support promises no response time', () => {
    const src = read('support');
    expect(src).toContain('no promised response');
    expect(src).not.toMatch(/within \d+ (hours?|days?)|24 hours|SLA guarantee/i);
    expect(src).toContain('/security/advisories/new');
  });

  it('about states the project is free, open source and unreleased', () => {
    const src = read('about');
    expect(src).toContain('free and open source');
    expect(src).toContain('not released');
  });

  it('changelog says there is no release', () => {
    expect(read('changelog')).toContain('no release yet');
  });
});
