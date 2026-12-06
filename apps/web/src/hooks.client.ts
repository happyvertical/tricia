import {
  createHandleClientError,
  initBrowserErrorReporting,
} from '@happyvertical/smrt-product-kit/errors/browser';
import * as Sentry from '@sentry/sveltekit';
import * as env from '$app/env/public';

const reporter = initBrowserErrorReporting({ sdk: Sentry, env });

export const handleError = createHandleClientError(reporter);
