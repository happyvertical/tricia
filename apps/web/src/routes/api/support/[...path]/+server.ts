import type { SupportHandler } from '@happyvertical/smrt-product-kit/support';
import * as privateEnv from '$app/env/private';
import { createTriciaSupportHandler, handleSupportEvent } from '../../../../lib/server/support.js';
import type { RequestHandler } from './$types';

let cachedHandler: SupportHandler | undefined;

function getHandler(): SupportHandler {
  const handler = cachedHandler ?? createTriciaSupportHandler({ env: privateEnv });
  cachedHandler = handler;
  return handler;
}

const dispatch: RequestHandler = (event) => handleSupportEvent(event, getHandler());

export const GET = dispatch;
export const POST = dispatch;
export const PUT = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;
export const fallback = dispatch;

export const prerender = false;
