import type { RequestHandler } from './$types';

export const GET: RequestHandler = () =>
  new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });

export const prerender = false;
