import { createUserManagementService } from '../auth/user-management.js';
import { requireJson } from '../middleware/auth-request-security.js';
import { authorize } from '../middleware/authorize.js';
import { createProtectedRouter } from './incident.routes.js';

export function createAdminUserRouter({ config, isDatabaseReady, authDependencies, jsonBody }) {
  const router = createProtectedRouter({ config, isDatabaseReady, authDependencies,
    requireDatabase: (ready) => async (_req, _res, next) => {
      if (!await ready()) return next(Object.assign(new Error(), { type: 'auth.unavailable' }));
      return next();
    },
  });
  const service = createUserManagementService(authDependencies?.userManagement);
  router.use(authorize({ roles: ['Admin'] }));
  router.get('/', async (req, res) => res.json(await service.list(req.query)));
  router.get('/engineers', async (_req, res) => res.json(await service.engineers()));
  router.patch('/:id', requireJson, jsonBody, async (req, res) => {
    res.json(await service.update(req.principal, req.params.id, req.body));
  });
  return router;
}
