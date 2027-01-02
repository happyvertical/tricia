import { initialApp } from 'virtual:smrt-cookbook-app';
import { getPreferencePrincipal } from '@happyvertical/smrt-preferences';
import { host, runtime } from '#lib/server/smrt.js';
import { createCookbookPreferences } from '#lib/stock/preferences.js';

export type {
  CookbookSaveResult,
  CookbookScope,
} from '#lib/stock/preferences.js';
export { SHELL_SURFACE } from '#lib/stock/preferences.js';
export const { loadCookbook, saveCookbookEdits, homePath } = createCookbookPreferences({
  runtime,
  app: async () => {
    const principal = getPreferencePrincipal();
    return principal ? host.cookbookApp(principal.tenantId) : initialApp;
  },
});
