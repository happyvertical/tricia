export const SITE_URL = 'https://tricia.happyvertical.com';
export const SITE_NAME = 'Tricia';
/** The headline, from the Design Pack (#36). The share card and the desktop app use it too. */
export const TAGLINE = 'An assistant and back office, built from your spreadsheets.';
/**
 * The line under the headline. The Design Pack's line is "Open source. No cloud required.";
 * "No cloud required." waits until the assistant runs on a local model end to end
 * (happyvertical/smrt#6122).
 */
export const SECONDARY_LINE = 'Open source.';
export const SITE_TITLE = `Tricia: ${TAGLINE.charAt(0).toLowerCase()}${TAGLINE.slice(1, -1)} (desktop beta)`;
export const SITE_DESCRIPTION = `${TAGLINE} ${SECONDARY_LINE} Tricia is a desktop app for one person: she turns the spreadsheets a business runs on into an app, one conversation at a time. Desktop beta: installers are published on GitHub Releases as builds are cut.`;
export const OG_IMAGE = {
  url: `${SITE_URL}/og.png`,
  width: 1200,
  height: 630,
  alt: `Tricia. ${TAGLINE} ${SECONDARY_LINE}`,
};

/** Public pages listed in sitemap.xml. Every route uses a trailing slash. */
export const SITEMAP_PATHS = [
  '/',
  '/download/',
  '/docs/',
  '/about/',
  '/support/',
  '/changelog/',
  '/privacy/',
  '/terms/',
] as const;

/** Absolute canonical URL for a pathname, using the site's trailing-slash convention. */
export function canonicalUrl(pathname: string): string {
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const last = path.slice(path.lastIndexOf('/') + 1);
  return `${SITE_URL}${last === '' || last.includes('.') ? path : `${path}/`}`;
}

export function buildSitemap(): string {
  const urls = SITEMAP_PATHS.map((p) => `  <url><loc>${canonicalUrl(p)}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function buildRobots(): string {
  return `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;
}
