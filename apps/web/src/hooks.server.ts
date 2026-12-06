import {
  createHandleServerError,
  initServerErrorReporting,
} from '@happyvertical/smrt-product-kit/errors';
import * as Sentry from '@sentry/sveltekit';
import type { Handle } from '@sveltejs/kit/hooks';
import * as env from '$app/env/private';

const reporter = initServerErrorReporting({ sdk: Sentry, env });

export const handle: Handle = reporter.enabled
  ? Sentry.sentryHandle()
  : ({ event, resolve }) => resolve(event);

export const handleError = createHandleServerError(reporter);
