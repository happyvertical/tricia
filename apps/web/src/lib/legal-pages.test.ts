import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (route: string) =>
  readFileSync(new URL(`../routes/${route}/+page.svelte`, import.meta.url), 'utf8');

describe('legal and info pages', () => {
  it('privacy is a draft and states opt-in error reports and no selling', () => {
    const src = read('privacy');
    expect(src).toContain('Draft pending legal review');
    expect(src).toContain('opt-in');
    expect(src).toContain('not yet published');
    expect(src).not.toMatch(/GDPR|CCPA/);
  });

  it('terms is a draft with an owner-confirmed governing law placeholder', () => {
    const src = read('terms');
    expect(src).toContain('Draft pending legal review');
    expect(src).toContain('[TO CONFIRM BY OWNER');
    expect(src).toContain('MIT');
  });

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

  it('brand page links the favicon and notes screenshot provenance', () => {
    const src = read('brand');
    expect(src).toContain('/favicon.svg');
    expect(src).toContain('0.62.0');
  });
});
