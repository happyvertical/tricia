import { launchServer } from './src/launch-server.js';
import { createLegacyHost } from './src/legacy-host.js';

launchServer(await createLegacyHost());
