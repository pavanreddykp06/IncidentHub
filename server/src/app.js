import cors from 'cors';
import express from 'express';
import { errorHandler } from './middleware/error-handler.js';
import { notFound } from './middleware/not-found.js';
import { createAdminUserRouter } from './routes/admin-user.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createDashboardRouter } from './routes/dashboard.routes.js';
import { createGuestIncidentRouter } from './routes/guest-incident.routes.js';
import { createHealthRouter } from './routes/health.routes.js';
import { createIncidentRouter } from './routes/incident.routes.js';

export function createApp({ config, isDatabaseReady, authDependencies, incidentDependencies }) {
  const app = express();
  const allowedOrigins = new Set(config.corsOrigins);
  const jsonBody = express.json({ limit: '100kb' });

  app.disable('x-powered-by');
  if (config.auth) {
    app.use('/api/auth', createAuthRouter({ config, isDatabaseReady, dependencies: authDependencies, jsonBody }));
    app.use('/api/public/incidents', (_req, res, next) => {
      res.set('Cache-Control', 'no-store');
      next();
    });
  }
  app.use((req, res, next) => {
    res.vary('Origin');
    const origin = req.get('Origin');
    if (origin !== undefined && !allowedOrigins.has(origin)) {
      return next(Object.assign(new Error(), { type: 'cors.origin.denied' }));
    }
    next();
  });
  app.use(cors({ origin: config.corsOrigins, credentials: false }));
  if (config.auth) {
    app.use('/api/public/incidents', createGuestIncidentRouter({
      isDatabaseReady, dependencies: incidentDependencies, jsonBody,
    }));
    app.use('/api/incidents', createIncidentRouter({
      config, isDatabaseReady, authDependencies, dependencies: incidentDependencies, jsonBody,
    }));
    app.use('/api/dashboard', createDashboardRouter({
      config, isDatabaseReady, authDependencies, dependencies: incidentDependencies,
    }));
    app.use('/api/admin/users', createAdminUserRouter({ config, isDatabaseReady, authDependencies, jsonBody }));
  }
  app.use(jsonBody);
  app.use('/api/health', createHealthRouter(isDatabaseReady));
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
