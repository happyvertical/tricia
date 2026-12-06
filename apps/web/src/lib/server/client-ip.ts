import type { RequestEvent } from '@sveltejs/kit';

/**
 * Resolve the client IP from SvelteKit's adapter-node trusted address logic
 * without trusting unverified forwarding headers directly.
 */
export function resolveEventClientIp(
  event: Pick<RequestEvent, 'getClientAddress'>,
): string | undefined {
  try {
    const ip = event.getClientAddress();
    return ip?.trim() || undefined;
  } catch {
    return undefined;
  }
}
