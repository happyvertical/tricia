import {
  createSupportHandler,
  type SupportHandler,
  type SupportHandlerOptions,
} from '@happyvertical/smrt-product-kit/support';
import type { RequestEvent } from '@sveltejs/kit';
import { resolveEventClientIp } from './client-ip.js';

const requestIps = new WeakMap<Request, string>();
const payloadTooLargeRequests = new WeakSet<Request>();

function isBodyLimitError(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === 'object' &&
    'status' in error &&
    (error as { status?: unknown }).status === 413
  );
}

export function createTriciaSupportHandler(
  options: Omit<SupportHandlerOptions, 'authenticate' | 'authorizeAdmin' | 'clientIp'> = {},
): SupportHandler {
  const userOnError = options.onError;
  return createSupportHandler({
    ...(options.env !== undefined ? { env: options.env } : {}),
    ...(options.config !== undefined ? { config: options.config } : {}),
    ...(options.client !== undefined ? { client: options.client } : {}),
    ...(options.fetch ? { fetch: options.fetch } : {}),
    ...(options.now ? { now: options.now } : {}),
    ...(options.basePath ? { basePath: options.basePath } : {}),
    ...(options.rateLimit ? { rateLimit: options.rateLimit } : {}),
    onError: (error, request) => {
      if (isBodyLimitError(error)) {
        payloadTooLargeRequests.add(request);
      }
      userOnError?.(error, request);
    },
    // Tricia's website has no user login; desktop installs use relay-minted guest tokens.
    authenticate: () => null,
    // Admin case views are not exposed on the public Tricia site.
    clientIp: (request) => requestIps.get(request),
  });
}

export async function handleSupportEvent(
  event: Pick<RequestEvent, 'request' | 'getClientAddress'>,
  handler: SupportHandler,
): Promise<Response> {
  const ip = resolveEventClientIp(event);
  if (ip) {
    requestIps.set(event.request, ip);
  }
  try {
    const response = await handler(event.request);
    if (response?.status === 500 && payloadTooLargeRequests.has(event.request)) {
      return new Response(
        JSON.stringify({
          error: 'Support request exceeds body size limit',
          code: 'payload_too_large',
        }),
        {
          status: 413,
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          },
        },
      );
    }
    return (
      response ??
      new Response(JSON.stringify({ error: 'Not found', code: 'not_found' }), {
        status: 404,
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
        },
      })
    );
  } finally {
    requestIps.delete(event.request);
    payloadTooLargeRequests.delete(event.request);
  }
}
