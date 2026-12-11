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
    expect(SITEMAP_PATHS).toHaveLength(8);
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

describe('logo set', () => {
  const variants = ['light', 'dark', 'mono', 'mono-reversed'];
  const kinds = ['icon', 'full'];

  it('ships SVG and PNG for every icon and full variant', () => {
    for (const kind of kinds) {
      for (const variant of variants) {
        const base = `../../static/brand/tricia-${kind}-${variant}`;
        const svg = readFileSync(new URL(`${base}.svg`, import.meta.url), 'utf8');
        expect(svg).toContain('<svg');
        expect(svg).toContain('aria-label="Tricia"');
        const png = readFileSync(new URL(`${base}.png`, import.meta.url));
        expect(png.subarray(1, 4).toString()).toBe('PNG');
      }
    }
  });

  it('ships the face master, app icon, avatar and both share cards', () => {
    for (const name of ['tricia-face', 'tricia-app-icon', 'tricia-avatar']) {
      const svg = readFileSync(new URL(`../../static/brand/${name}.svg`, import.meta.url), 'utf8');
      expect(svg).toContain('aria-label="Tricia"');
    }
    for (const name of ['tricia-app-icon', 'tricia-avatar', 'tricia-og-light', 'tricia-og-dark']) {
      const png = readFileSync(new URL(`../../static/brand/${name}.png`, import.meta.url));
      expect(png.subarray(1, 4).toString()).toBe('PNG');
    }
  });

  it('keeps the landing page screenshots in step with docs/screenshots', () => {
    for (const name of ['01-home', '04-report', '05-changes-waiting']) {
      for (const suffix of ['', '-dark']) {
        const site = readFileSync(
          new URL(`../../static/screenshots/${name}${suffix}.png`, import.meta.url),
        );
        const docs = readFileSync(
          new URL(`../../../../docs/screenshots/${name}${suffix}.png`, import.meta.url),
        );
        expect(site.equals(docs)).toBe(true);
      }
    }
  });
});
