import { createDashboardService } from '../incidents/dashboard.js';
import { createProtectedRouter } from './incident.routes.js';

export function createDashboardRouter({ config, isDatabaseReady, authDependencies, dependencies }) {
  const router = createProtectedRouter({ config, isDatabaseReady, authDependencies });
  const summarize = createDashboardService({ now: authDependencies?.now, ...dependencies });
  router.get('/summary', async (req, res) => res.json(await summarize(req.principal)));
  return router;
}
