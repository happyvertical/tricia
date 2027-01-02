import { guarded, json, ownerOf } from '#lib/server/http.js';
import { packageImportOptions } from '#lib/server/package-import.js';
import type { RequestHandler } from './$types';

/** Whether the app's packages offer anything a workbook can fill. */
export const GET: RequestHandler = guarded(async (event) =>
  json(await packageImportOptions(await ownerOf(event))),
);
