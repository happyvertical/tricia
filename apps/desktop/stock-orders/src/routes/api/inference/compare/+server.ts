import { inferenceSettingsController } from '#lib/server/settings.js';
import { runtime } from '#lib/server/smrt.js';
import { createInferenceHistoryRoutes } from '#lib/stock/settings.js';

const handlers = createInferenceHistoryRoutes(inferenceSettingsController(), () =>
  runtime.database(),
);
export const POST = handlers.POST;
