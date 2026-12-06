import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GET as robots } from '../routes/robots.txt/+server';
import { GET as sitemap } from '../routes/sitemap.xml/+server';
import { buildSitemap, canonicalUrl, SITE_URL, SITEMAP_PATHS } from './site';

describe('site constants', () => {
  it('builds canonical URLs with the trailing-slash convention', () => {
    expect(canonicalUrl('/')).toBe(`${SITE_URL}/`);
    expect(canonicalUrl('/docs')).toBe(`${SITE_URL}/docs/`);
    expect(canonicalUrl('/docs/')).toBe(`${SITE_URL}/docs/`);
    expect(canonicalUrl('/og.png')).toBe(`${SITE_URL}/og.png`);
  });

  it('lists every public page in the sitemap', () => {
    const xml = buildSitemap();
    for (const path of SITEMAP_PATHS) expect(xml).toContain(`<loc>${SITE_URL}${path}</loc>`);
    expect(SITEMAP_PATHS).toHaveLength(9);
  });
});

describe('crawler routes', () => {
  it('serves sitemap.xml as XML', async () => {
    const res = sitemap();
    expect(res.headers.get('content-type')).toContain('application/xml');
    expect(await res.text()).toContain('<urlset');
  });

  it('serves robots.txt pointing at the sitemap', async () => {
    const res = robots();
    expect(res.headers.get('content-type')).toContain('text/plain');
    expect(await res.text()).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
  });
});

describe('static assets', () => {
  it('has a valid web manifest', () => {
    const manifest = JSON.parse(
      readFileSync(new URL('../../static/manifest.webmanifest', import.meta.url), 'utf8'),
    );
    expect(manifest.name).toBe('Tricia');
    expect(manifest.display).toBe('browser');
    expect(manifest.icons.length).toBeGreaterThan(0);
  });

  it('has a complete security.txt', () => {
    const txt = readFileSync(
      new URL('../../static/.well-known/security.txt', import.meta.url),
      'utf8',
    );
    for (const field of ['Contact:', 'Expires:', 'Canonical:', 'Policy:'])
      expect(txt).toContain(field);
  });
});
