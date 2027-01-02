/** Register workflow handlers before the embedded fenced runner starts. */

import type { TaskRunner } from '@happyvertical/smrt-jobs';
import { requireLocalProfile } from './host.ts';
import { createShellImportService } from './import-workflow.ts';
import { runtime } from './smrt.ts';

let pending: Promise<ReturnType<typeof createShellImportService>> | undefined;
let runner: TaskRunner | undefined;
let service: ReturnType<typeof createShellImportService> | undefined;
let afterRegistration: (() => Promise<void>) | undefined;
export function shellImports(onRegistered?: () => Promise<void>) {
  // If boot fails before the workbook handlers exist, defer starting the
  // other queue until the next attempt has actually registered them.
  if (onRegistered && !pending) afterRegistration = onRegistered;
  pending ??= (async () => {
    // Workbook import runs on the embedded job runner of the desktop's local
    // runtime; the hosted app has no such runner yet.
    await requireLocalProfile('Workbook import');
    const local = await runtime.localRuntime();
    // Registration closes while any runner is active. Keep the workflow
    // handlers and subscriptions across retries, even if another queue
    // starts between a failed boot and the owner's next visit to Import.
    service ??= createShellImportService({
      db: local.db,
      root: local.paths.root,
    });
    const next = service;
    try {
      runner = await local.createEmbeddedJobRunner({
        claimFencing: true,
        concurrency: 1,
        retention: false,
      });
      runner.on('job:failed', () => {
        void next.recover(false).catch(() => {});
      });
      // TaskRunner.start recovers stale workers/jobs; recovery then admits their workflow resumes.
      await runner.start();
      await next.recover();
      return next;
    } catch (error) {
      await runner?.stop();
      runner = undefined;
      throw error;
    } finally {
      const startOtherQueue = afterRegistration;
      afterRegistration = undefined;
      await startOtherQueue?.();
    }
  })();
  const starting = pending;
  starting.catch(() => {
    if (pending === starting) pending = undefined;
  });
  return starting;
}
/**
 * Stop the import runner and wait for the jobs it is running (`TaskRunner.stop`
 * waits for active jobs). Called by the shutdown sequence (`installShutdown`
 * `stopWork`), after the listener stopped and before the apps close, so an
 * import in flight finishes against an open host.
 */
export async function stopShellImports(otherQueueStopped?: Promise<void>) {
  // A lazy retry must not start the document queue after its drain began.
  afterRegistration = undefined;
  // A start still in progress settles first, so its runner is the one stopped.
  await pending?.catch(() => {});
  await runner?.stop();
  runner = undefined;
  // smrt-jobs only allows unregistering handlers after both queues drain.
  await otherQueueStopped;
  service?.dispose();
  service = undefined;
  pending = undefined;
}
