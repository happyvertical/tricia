import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (route: string) =>
  readFileSync(
    new URL(`../routes/${route}/+page.svelte`.replace('//', '/'), import.meta.url),
    'utf8',
  );

describe('info pages', () => {
  it('support promises no response time', () => {
    const src = read('support');
    expect(src).toContain('no promised response');
    expect(src).not.toMatch(/within \d+ (hours?|days?)|24 hours|SLA guarantee/i);
    expect(src).toContain('/security/advisories/new');
  });

  it('about states the project is free, open source and in desktop beta', () => {
    const src = read('about');
    expect(src).toContain('free and open source');
    expect(src).toContain('Desktop beta');
  });

  it('changelog reads GitHub Releases and says when there is none', () => {
    const src = read('changelog');
    expect(src).toContain('fetchReleases');
    expect(src).toContain('no release notes yet');
    expect(src).toContain('releases.atom');
  });

  it('landing page has one download call to action to the releases page', () => {
    const src = read('');
    expect(src).toContain('Desktop beta');
    expect(src).toContain('href={RELEASES_URL}');
    expect(src.match(/class="button/g)).toHaveLength(1);
    expect(src).toContain('/support/');
  });

  it('privacy is the signed policy: opt-in error reports, no selling, no draft wording', () => {
    const src = read('privacy');
    expect(src).toContain('opt-in');
    expect(src).toContain('does not sell your data');
    expect(src).toContain('Effective date: 2026-12-07');
    expect(src).not.toMatch(/draft|pending legal review|no signed release/i);
  });

  it('terms are the signed terms: MIT, Alberta law, no draft wording', () => {
    const src = read('terms');
    expect(src).toContain('MIT');
    expect(src).toContain('Province of Alberta');
    expect(src).toContain('Effective date: 2026-12-07');
    expect(src).not.toMatch(/draft|pending legal review|no signed release|Default taken/i);
  });

  it('footer links the privacy policy and the terms', () => {
    const src = readFileSync(new URL('../routes/+layout.svelte', import.meta.url), 'utf8');
    expect(src).toContain('href="/privacy/"');
    expect(src).toContain('href="/terms/"');
  });
});
