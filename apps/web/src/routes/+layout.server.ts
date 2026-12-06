import { publicAnalyticsVariables } from '@happyvertical/smrt-product-kit/analytics';
import * as privateEnv from '$app/env/private';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({
  analytics: publicAnalyticsVariables(privateEnv),
});
