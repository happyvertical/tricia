import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
  WORK_SUPPORT_URL: { schema: (value) => value },
  WORK_SUPPORT_PRODUCT_KEY: { schema: (value) => value },
  WORK_SUPPORT_SECRET: { schema: (value) => value },
  GLITCHTIP_DSN: { schema: (value) => value },
  PUBLIC_GLITCHTIP_DSN: { public: true, schema: (value) => value },
  MATOMO_URL: { schema: (value) => value },
  MATOMO_SITE_ID: { schema: (value) => value },
  PUBLIC_MATOMO_URL: { public: true, schema: (value) => value },
  PUBLIC_MATOMO_SITE_ID: { public: true, schema: (value) => value },
  PUBLIC_ANALYTICS_ALLOW_DEVELOPMENT: { public: true, schema: (value) => value },
});
