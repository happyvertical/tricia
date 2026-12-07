import { buildSitemap } from '../../lib/site';

export const GET = () =>
  new Response(buildSitemap(), {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });

export const prerender = true;
