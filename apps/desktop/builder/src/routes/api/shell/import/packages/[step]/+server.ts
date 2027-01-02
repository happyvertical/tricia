import { requireLocalProfile } from '#lib/server/host.js';
import { workbookConsentResponse } from '#lib/server/import-workflow.js';
import { guarded, HttpError, ownerOf } from '#lib/server/http.js';
import {
  applyPackageImport,
  proposePackageImport,
  readPackageImportUpload,
  reviewOpeningStock,
  reviewPackageImport,
} from '#lib/server/package-import.js';
import type { RequestHandler } from './$types';

/**
 * `propose` asks the assistant how to read the workbook; `review` says what
 * an import would do; `apply` does what was reviewed.
 */
export const POST: RequestHandler = guarded(async (event) => {
  const owner = await ownerOf(event);
  await requireLocalProfile('Package workbook import');
  const { step } = event.params;
  if (step === 'stock')
    return reviewOpeningStock(
      owner,
      await readPackageImportUpload(event.request, 'stock'),
    );
  if (step === 'propose') {
    try {
      return await proposePackageImport(
        owner,
        await readPackageImportUpload(event.request, 'note'),
      );
    } catch (error) {
      return workbookConsentResponse(error);
    }
  }
  if (step !== 'review' && step !== 'apply')
    throw new HttpError(404, 'Not found');
  const upload = await readPackageImportUpload(event.request);
  return step === 'review'
    ? reviewPackageImport(owner, upload)
    : applyPackageImport(owner, upload);
});
