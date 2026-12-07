import * as privateEnv from '$app/env/private';
import { resolveEventClientIp } from '../../../lib/server/client-ip.js';
import { createDesktopErrorRelayHandler } from '../../../lib/server/desktop-errors.js';
import type { RequestHandler } from './$types';

const handleRelay = createDesktopErrorRelayHandler({ env: privateEnv });

export const POST: RequestHandler = (event) =>
  handleRelay(event.request, resolveEventClientIp(event));

export const prerender = false;
