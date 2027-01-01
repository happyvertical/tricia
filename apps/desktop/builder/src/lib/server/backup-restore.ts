// Which snapshots the app shell can open (#6445). The restore itself is shared:
// `@happyvertical/smrt-cli/local-services`.
import { join } from 'node:path';
import {
  type BackupPlace,
  type CandidateRules,
  RestoreRefused,
  settlePendingRestore as settle,
  type VaultService,
} from '@happyvertical/smrt-cli/local-services';
import { hasUserAppDatabase, inspectUserApp } from '../../engine/index.ts';
import { USER_APP_DIRNAME } from './backup-copy.ts';
import { offeredPackages } from './offered-packages.ts';

/** The shell's data: its own database and, if there is one, the user's app. */
export const shellCandidates: CandidateRules = {
  async verify(_candidate, database) {
    // Historical Stock and orders backups have no external kind marker.
    const other = database
      .prepare(
        "SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = '_smrt_cookbook_host'",
      )
      .get();
    if (other) throw new RestoreRefused('other_kind');
  },
  // Both folder and vault restores call this before replacing the live root.
  async verifyAdditionalData(candidate) {
    const app = join(candidate, USER_APP_DIRNAME);
    if (!hasUserAppDatabase(app)) return;
    const found = await inspectUserApp({
      dataDir: app,
      ...offeredPackages(),
    }).catch(() => null);
    if (!found?.integrity || !found.recorded)
      throw new RestoreRefused('backup_damaged');
  },
};

/** The start of the shell: see the shared `settlePendingRestore`. */
export const settlePendingRestore = (
  place: BackupPlace,
  options: { service?: VaultService; warn?: (line: string) => void } = {},
): Promise<void> => settle(place, { ...options, rules: shellCandidates });
