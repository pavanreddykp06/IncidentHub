import cors from 'cors';
import express from 'express';
import { errorHandler } from './middleware/error-handler.js';
import { notFound } from './middleware/not-found.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createHealthRouter } from './routes/health.routes.js';

export function createApp({ config, isDatabaseReady, authDependencies }) {
  const app = express();
  const allowedOrigins = new Set(config.corsOrigins);
  const jsonBody = express.json({ limit: '100kb' });

  app.disable('x-powered-by');
  if (config.auth) {
    app.use('/api/auth', createAuthRouter({ config, isDatabaseReady, dependencies: authDependencies, jsonBody }));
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
  app.use(jsonBody);
  app.use('/api/health', createHealthRouter(isDatabaseReady));
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
