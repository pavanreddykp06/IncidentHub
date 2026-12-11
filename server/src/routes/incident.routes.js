import express from 'express';
import { createAccessTokens } from '../auth/tokens.js';
import { createIncidentService } from '../incidents/service.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { requireJson } from '../middleware/auth-request-security.js';
import { refreshSessionRepository } from '../models/refresh-session.js';
import { userRepository } from '../models/user.js';

export function requireIncidentDatabase(isDatabaseReady) {
  return async (_req, _res, next) => {
    if (!await isDatabaseReady()) return next(Object.assign(new Error(), { type: 'incident.unavailable' }));
    return next();
  };
}

export function createProtectedRouter({ config, isDatabaseReady, authDependencies = {},
  requireDatabase = requireIncidentDatabase }) {
  const router = express.Router();
  const { users = userRepository, sessions = refreshSessionRepository, now } = authDependencies;
  router.use(requireDatabase(isDatabaseReady));
  router.use(authenticate({ accessTokens: createAccessTokens(config.auth, now), sessions, users, now }));
  return router;
}

export function createIncidentRouter({ config, isDatabaseReady, authDependencies = {}, dependencies, jsonBody }) {
  const router = createProtectedRouter({ config, isDatabaseReady, authDependencies });
  const { users, now } = authDependencies;
  const service = createIncidentService({ users, now, ...dependencies });
  const admin = authorize({ roles: ['Admin'] });
  router.post('/', requireJson, jsonBody, async (req, res) => {
    res.status(201).json(await service.create(req.principal, req.body));
  });
  router.get('/', async (req, res) => res.json(await service.list(req.principal, req.query)));
  router.get('/:reference', async (req, res) => {
    res.json(await service.detail(req.principal, req.params.reference, req.query));
  });
  router.get('/:reference/activity', async (req, res) => {
    res.json(await service.activity(req.principal, req.params.reference, req.query));
  });
  router.get('/:reference/comments', async (req, res) => {
    res.json(await service.listComments(req.principal, req.params.reference, req.query));
  });
  router.post('/:reference/comments', requireJson, jsonBody, async (req, res) => {
    res.status(201).json(await service.createComment(req.principal, req.params.reference, req.body));
  });
  router.patch('/:reference', authorize({ roles: ['Admin', 'Reporter'] }), requireJson, jsonBody, async (req, res) => {
    res.json(await service.edit(req.principal, req.params.reference, req.body));
  });
  router.patch('/:reference/assignment', admin, requireJson, jsonBody, async (req, res) => {
    res.json(await service.assign(req.principal, req.params.reference, req.body));
  });
  router.patch('/:reference/status', authorize({ roles: ['Admin', 'Engineer'] }), requireJson, jsonBody, async (req, res) => {
    res.json(await service.changeStatus(req.principal, req.params.reference, req.body));
  });
  router.post('/:reference/archive', admin, async (req, res) => res.json(await service.archive(req.principal, req.params.reference)));
  router.post('/:reference/restore', admin, async (req, res) => res.json(await service.restore(req.principal, req.params.reference)));
  return router;
}
