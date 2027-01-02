// GET reads the choices and saved settings. POST is the owner's explicit
// decision for this one binding. No tool or generic package action can set it.
import { requireLocalProfile } from '#lib/server/host.js';
import {
  guarded,
  HttpError,
  json,
  ownerOf,
  readJson,
} from '#lib/server/http.js';
import {
  approveMarketStock,
  marketStockSetup,
} from '#lib/server/market-stock.js';
import { runAs } from '#lib/server/owner.js';
import { isPhoneRequest } from '#lib/server/phone-sessions.js';
import type { RequestEvent, RequestHandler } from './$types';

async function requireBrowser(event: RequestEvent) {
  const origin = event.request.headers.get('origin');
  const site = event.request.headers.get('sec-fetch-site');
  if (
    event.locals.principalKind !== 'human' ||
    event.request.headers.has('authorization') ||
    (await isPhoneRequest(event)) ||
    site === 'cross-site' ||
    site === 'same-site' ||
    (origin !== null && origin !== event.url.origin) ||
    (event.request.method === 'POST' && origin === null)
  )
    throw new HttpError(403, 'Use the owner’s browser on this computer.');
  await requireLocalProfile('Market stock setup');
}

export const GET: RequestHandler = guarded(async (event) => {
  const owner = await ownerOf(event);
  await requireBrowser(event);
  return json({ setup: await runAs(owner, () => marketStockSetup(owner)) });
});

export const POST: RequestHandler = guarded(async (event) => {
  const owner = await ownerOf(event);
  await requireBrowser(event);
  const body = await readJson(event.request);
  return json({
    settings: await runAs(owner, () => approveMarketStock(owner, body)),
  });
});
