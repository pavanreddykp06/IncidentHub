import cors from 'cors';
import express from 'express';
import { errorHandler } from './middleware/error-handler.js';
import { notFound } from './middleware/not-found.js';
import { createHealthRouter } from './routes/health.routes.js';

export function createApp({ config, isDatabaseReady }) {
  const app = express();
  const allowedOrigins = new Set(config.corsOrigins);

  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.vary('Origin');
    const origin = req.get('Origin');
    if (origin !== undefined && !allowedOrigins.has(origin)) {
      return next(Object.assign(new Error(), { type: 'cors.origin.denied' }));
    }
    next();
  });
  app.use(cors({ origin: config.corsOrigins, credentials: false }));
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/health', createHealthRouter(isDatabaseReady));
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
