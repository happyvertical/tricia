import { buildRobots } from '../../lib/site';

export const GET = () =>
  new Response(buildRobots(), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });

export const prerender = true;
