import express from 'express';
import { createGuestIncidentService } from '../incidents/guest-service.js';
import { createRequestLimiter, requireJson } from '../middleware/auth-request-security.js';
import { requireIncidentDatabase } from './incident.routes.js';

export function createGuestIncidentRouter({ isDatabaseReady, dependencies, jsonBody }) {
  const router = express.Router();
  const service = createGuestIncidentService(dependencies);
  const submitLimit = createRequestLimiter({ identifier: 'guest-incident-submission', limit: 10 });
  const trackLimit = createRequestLimiter({ identifier: 'guest-incident-tracking', limit: 30 });
  const ready = requireIncidentDatabase(isDatabaseReady);
  router.post('/', submitLimit, requireJson, ready, jsonBody, async (req, res) => {
    res.status(201).json(await service.submit(req.body));
  });
  router.post('/track', trackLimit, requireJson, ready, jsonBody, async (req, res) => {
    res.json(await service.track(req.body));
  });
  return router;
}
